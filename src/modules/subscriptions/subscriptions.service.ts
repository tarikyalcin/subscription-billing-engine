import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Subscription, SubscriptionStatus } from './entities/subscription.entity';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import { CancelSubscriptionDto } from './dto/cancel-subscription.dto';
import { PlansService } from '../plans/plans.service';
import { UsersService } from '../users/users.service';
import { KafkaProducerService } from '../kafka/kafka.producer.service';
import { KafkaTopic } from '../kafka/kafka.events';
import { BillingCycle } from '../plans/entities/plan.entity';

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(
    @InjectRepository(Subscription)
    private readonly subscriptionRepository: Repository<Subscription>,
    private readonly plansService: PlansService,
    private readonly usersService: UsersService,
    private readonly kafkaProducer: KafkaProducerService,
  ) {}

  private calculateEndDate(startDate: Date, billingCycle: BillingCycle): Date {
    const end = new Date(startDate);
    switch (billingCycle) {
      case BillingCycle.MONTHLY:
        end.setMonth(end.getMonth() + 1);
        break;
      case BillingCycle.QUARTERLY:
        end.setMonth(end.getMonth() + 3);
        break;
      case BillingCycle.ANNUAL:
        end.setFullYear(end.getFullYear() + 1);
        break;
    }
    return end;
  }

  async create(dto: CreateSubscriptionDto): Promise<Subscription> {
    await this.usersService.findOne(dto.userId);
    const plan = await this.plansService.findOne(dto.planId);

    const existingActive = await this.subscriptionRepository.findOne({
      where: {
        userId: dto.userId,
        status: SubscriptionStatus.ACTIVE,
      },
    });

    if (existingActive) {
      throw new BadRequestException('User already has an active subscription');
    }

    const startDate = dto.startDate ? new Date(dto.startDate) : new Date();
    const trialEndDate = plan.trialDays > 0
      ? new Date(startDate.getTime() + plan.trialDays * 86400000)
      : null;

    const endDate = this.calculateEndDate(startDate, plan.billingCycle);
    const status = plan.trialDays > 0
      ? SubscriptionStatus.TRIAL
      : SubscriptionStatus.ACTIVE;

    const subscription = this.subscriptionRepository.create({
      userId: dto.userId,
      planId: dto.planId,
      status,
      startDate,
      endDate,
      trialEndDate,
      autoRenew: dto.autoRenew ?? true,
      metadata: dto.metadata,
    });

    const saved = await this.subscriptionRepository.save(subscription);

    await this.kafkaProducer.emit(KafkaTopic.SUBSCRIPTION_CREATED, {
      subscriptionId: saved.id,
      userId: saved.userId,
      planId: saved.planId,
      startDate: saved.startDate.toISOString(),
      endDate: saved.endDate.toISOString(),
    });

    this.logger.log(`Subscription created: ${saved.id} for user ${saved.userId}`);
    return saved;
  }

  async findAll(): Promise<Subscription[]> {
    return this.subscriptionRepository.find({
      relations: ['plan'],
      order: { createdAt: 'DESC' },
    });
  }

  async findByUser(userId: string): Promise<Subscription[]> {
    return this.subscriptionRepository.find({
      where: { userId },
      relations: ['plan'],
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<Subscription> {
    const subscription = await this.subscriptionRepository.findOne({
      where: { id },
      relations: ['plan', 'user'],
    });
    if (!subscription) {
      throw new NotFoundException(`Subscription #${id} not found`);
    }
    return subscription;
  }

  async cancel(id: string, dto: CancelSubscriptionDto): Promise<Subscription> {
    const subscription = await this.findOne(id);

    if (
      subscription.status === SubscriptionStatus.CANCELLED ||
      subscription.status === SubscriptionStatus.EXPIRED
    ) {
      throw new BadRequestException('Subscription is already cancelled or expired');
    }

    subscription.status = SubscriptionStatus.CANCELLED;
    subscription.cancelledAt = new Date();
    subscription.cancellationReason = dto.reason;
    subscription.autoRenew = false;

    const saved = await this.subscriptionRepository.save(subscription);

    await this.kafkaProducer.emit(KafkaTopic.SUBSCRIPTION_CANCELLED, {
      subscriptionId: saved.id,
      userId: saved.userId,
      cancelledAt: saved.cancelledAt.toISOString(),
      reason: dto.reason,
    });

    this.logger.log(`Subscription cancelled: ${id}`);
    return saved;
  }

  async renew(id: string): Promise<Subscription> {
    const subscription = await this.findOne(id);

    if (subscription.status !== SubscriptionStatus.ACTIVE) {
      throw new BadRequestException('Only active subscriptions can be renewed');
    }

    const plan = subscription.plan;
    const newEndDate = this.calculateEndDate(subscription.endDate, plan.billingCycle);

    subscription.endDate = newEndDate;
    subscription.renewalCount += 1;

    const saved = await this.subscriptionRepository.save(subscription);

    await this.kafkaProducer.emit(KafkaTopic.SUBSCRIPTION_RENEWED, {
      subscriptionId: saved.id,
      userId: saved.userId,
      planId: saved.planId,
      newEndDate: saved.endDate.toISOString(),
      renewalCount: saved.renewalCount,
    });

    this.logger.log(`Subscription renewed: ${id}, renewal #${saved.renewalCount}`);
    return saved;
  }
}
