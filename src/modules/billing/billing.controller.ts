import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  ParseUUIDPipe,
  Patch,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { BillingService } from './billing.service';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { ProcessPaymentDto } from './dto/process-payment.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('Billing')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  // Invoices
  @Post('invoices')
  @ApiOperation({ summary: 'Create a new invoice' })
  @ApiResponse({ status: 201, description: 'Invoice created' })
  createInvoice(@Body() createInvoiceDto: CreateInvoiceDto) {
    return this.billingService.createInvoice(createInvoiceDto);
  }

  @Get('invoices')
  @ApiOperation({ summary: 'List all invoices' })
  findAllInvoices() {
    return this.billingService.findAllInvoices();
  }

  @Get('invoices/user/:userId')
  @ApiOperation({ summary: 'Get invoices for a user' })
  findInvoicesByUser(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.billingService.findInvoicesByUser(userId);
  }

  @Get('invoices/:id')
  @ApiOperation({ summary: 'Get invoice by ID' })
  findInvoice(@Param('id', ParseUUIDPipe) id: string) {
    return this.billingService.findInvoice(id);
  }

  @Patch('invoices/:id/void')
  @ApiOperation({ summary: 'Void an invoice' })
  voidInvoice(@Param('id', ParseUUIDPipe) id: string) {
    return this.billingService.voidInvoice(id);
  }

  // Payments
  @Post('payments')
  @ApiOperation({ summary: 'Process a payment for an invoice' })
  @ApiResponse({ status: 201, description: 'Payment processed' })
  @ApiResponse({ status: 400, description: 'Invalid payment or invoice already paid' })
  processPayment(@Body() processPaymentDto: ProcessPaymentDto) {
    return this.billingService.processPayment(processPaymentDto);
  }

  @Get('payments/invoice/:invoiceId')
  @ApiOperation({ summary: 'Get payments for an invoice' })
  findPaymentsByInvoice(@Param('invoiceId', ParseUUIDPipe) invoiceId: string) {
    return this.billingService.findPaymentsByInvoice(invoiceId);
  }

  @Get('payments/user/:userId')
  @ApiOperation({ summary: 'Get payments for a user' })
  findPaymentsByUser(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.billingService.findPaymentsByUser(userId);
  }
}
