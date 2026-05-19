import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { Invoice, InvoiceStatus } from './entities/invoice.entity';
import { Payment, PaymentStatus } from './entities/payment.entity';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { ProcessPaymentDto } from './dto/process-payment.dto';
import { KafkaProducerService } from '../kafka/kafka.producer.service';
import { KafkaTopic } from '../kafka/kafka.events';
import { UsersService } from '../users/users.service';

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    @InjectRepository(Invoice)
    private readonly invoiceRepository: Repository<Invoice>,
    @InjectRepository(Payment)
    private readonly paymentRepository: Repository<Payment>,
    private readonly kafkaProducer: KafkaProducerService,
    private readonly usersService: UsersService,
  ) {}

  private generateInvoiceNumber(): string {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const random = Math.floor(Math.random() * 100000).toString().padStart(5, '0');
    return `INV-${year}${month}-${random}`;
  }

  async createInvoice(dto: CreateInvoiceDto): Promise<Invoice> {
    await this.usersService.findOne(dto.userId);

    const subtotal = dto.lineItems.reduce((sum, item) => sum + item.total, 0);
    const taxRate = dto.taxRate ?? 0;
    const taxAmount = Number(((subtotal * taxRate) / 100).toFixed(2));
    const discountAmount = dto.discountAmount ?? 0;
    const total = Number((subtotal + taxAmount - discountAmount).toFixed(2));

    const invoice = this.invoiceRepository.create({
      invoiceNumber: this.generateInvoiceNumber(),
      userId: dto.userId,
      subscriptionId: dto.subscriptionId,
      lineItems: dto.lineItems,
      subtotal,
      taxRate,
      taxAmount,
      discountAmount,
      total,
      currency: dto.currency ?? 'USD',
      dueDate: new Date(dto.dueDate),
      notes: dto.notes,
      status: InvoiceStatus.PENDING,
    });

    const saved = await this.invoiceRepository.save(invoice);

    await this.kafkaProducer.emit(KafkaTopic.INVOICE_GENERATED, {
      invoiceId: saved.id,
      subscriptionId: saved.subscriptionId,
      userId: saved.userId,
      amount: saved.total,
      currency: saved.currency,
      dueDate: saved.dueDate.toISOString(),
    });

    this.logger.log(`Invoice created: ${saved.invoiceNumber} for user ${saved.userId}`);
    return saved;
  }

  async findAllInvoices(): Promise<Invoice[]> {
    return this.invoiceRepository.find({
      order: { createdAt: 'DESC' },
    });
  }

  async findInvoicesByUser(userId: string): Promise<Invoice[]> {
    return this.invoiceRepository.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  async findInvoice(id: string): Promise<Invoice> {
    const invoice = await this.invoiceRepository.findOne({ where: { id } });
    if (!invoice) {
      throw new NotFoundException(`Invoice #${id} not found`);
    }
    return invoice;
  }

  async processPayment(dto: ProcessPaymentDto): Promise<Payment> {
    const invoice = await this.findInvoice(dto.invoiceId);

    if (invoice.status === InvoiceStatus.PAID) {
      throw new BadRequestException('Invoice is already paid');
    }

    if (invoice.status === InvoiceStatus.VOID) {
      throw new BadRequestException('Cannot pay a voided invoice');
    }

    if (dto.amount !== Number(invoice.total)) {
      throw new BadRequestException(
        `Payment amount ${dto.amount} does not match invoice total ${invoice.total}`,
      );
    }

    const payment = this.paymentRepository.create({
      invoiceId: dto.invoiceId,
      userId: invoice.userId,
      amount: dto.amount,
      currency: dto.currency ?? invoice.currency,
      paymentMethod: dto.paymentMethod,
      transactionId: dto.transactionId ?? uuidv4(),
      status: PaymentStatus.PROCESSING,
      metadata: dto.metadata,
    });

    const savedPayment = await this.paymentRepository.save(payment);

    // Simulate payment processing
    try {
      savedPayment.status = PaymentStatus.SUCCEEDED;
      savedPayment.processedAt = new Date();
      await this.paymentRepository.save(savedPayment);

      invoice.status = InvoiceStatus.PAID;
      invoice.paidAt = new Date();
      await this.invoiceRepository.save(invoice);

      await this.kafkaProducer.emit(KafkaTopic.PAYMENT_PROCESSED, {
        paymentId: savedPayment.id,
        invoiceId: savedPayment.invoiceId,
        userId: savedPayment.userId,
        amount: savedPayment.amount,
        currency: savedPayment.currency,
        processedAt: savedPayment.processedAt.toISOString(),
      });

      this.logger.log(`Payment processed: ${savedPayment.id} for invoice ${invoice.invoiceNumber}`);
    } catch (error) {
      savedPayment.status = PaymentStatus.FAILED;
      savedPayment.failureReason = error.message;
      await this.paymentRepository.save(savedPayment);

      await this.kafkaProducer.emit(KafkaTopic.PAYMENT_FAILED, {
        invoiceId: dto.invoiceId,
        userId: invoice.userId,
        amount: dto.amount,
        reason: error.message,
        failedAt: new Date().toISOString(),
      });

      throw error;
    }

    return savedPayment;
  }

  async findPaymentsByInvoice(invoiceId: string): Promise<Payment[]> {
    return this.paymentRepository.find({
      where: { invoiceId },
      order: { createdAt: 'DESC' },
    });
  }

  async findPaymentsByUser(userId: string): Promise<Payment[]> {
    return this.paymentRepository.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  async voidInvoice(id: string): Promise<Invoice> {
    const invoice = await this.findInvoice(id);

    if (invoice.status === InvoiceStatus.PAID) {
      throw new BadRequestException('Cannot void a paid invoice');
    }

    invoice.status = InvoiceStatus.VOID;
    return this.invoiceRepository.save(invoice);
  }
}
