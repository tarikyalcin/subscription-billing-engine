import {
  Injectable,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Plan, PlanStatus } from './entities/plan.entity';
import { CreatePlanDto } from './dto/create-plan.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';

@Injectable()
export class PlansService {
  private readonly logger = new Logger(PlansService.name);

  constructor(
    @InjectRepository(Plan)
    private readonly planRepository: Repository<Plan>,
  ) {}

  async create(createPlanDto: CreatePlanDto): Promise<Plan> {
    const existing = await this.planRepository.findOne({
      where: { name: createPlanDto.name },
    });

    if (existing) {
      throw new ConflictException(`Plan with name "${createPlanDto.name}" already exists`);
    }

    const plan = this.planRepository.create(createPlanDto);
    const saved = await this.planRepository.save(plan);
    this.logger.log(`Plan created: ${saved.id} - ${saved.name}`);
    return saved;
  }

  async findAll(): Promise<Plan[]> {
    return this.planRepository.find({
      where: { status: PlanStatus.ACTIVE },
      order: { sortOrder: 'ASC', createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<Plan> {
    const plan = await this.planRepository.findOne({ where: { id } });
    if (!plan) {
      throw new NotFoundException(`Plan #${id} not found`);
    }
    return plan;
  }

  async update(id: string, updatePlanDto: UpdatePlanDto): Promise<Plan> {
    const plan = await this.findOne(id);
    Object.assign(plan, updatePlanDto);
    return this.planRepository.save(plan);
  }

  async remove(id: string): Promise<void> {
    const plan = await this.findOne(id);
    plan.status = PlanStatus.INACTIVE;
    await this.planRepository.save(plan);
    this.logger.log(`Plan deactivated: ${id}`);
  }
}
