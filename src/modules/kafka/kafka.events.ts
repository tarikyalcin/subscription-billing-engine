export enum KafkaTopic {
  SUBSCRIPTION_CREATED = 'subscription.created',
  SUBSCRIPTION_UPDATED = 'subscription.updated',
  SUBSCRIPTION_CANCELLED = 'subscription.cancelled',
  SUBSCRIPTION_RENEWED = 'subscription.renewed',
  INVOICE_GENERATED = 'invoice.generated',
  INVOICE_PAID = 'invoice.paid',
  INVOICE_OVERDUE = 'invoice.overdue',
  PAYMENT_PROCESSED = 'payment.processed',
  PAYMENT_FAILED = 'payment.failed',
  USER_CREATED = 'user.created',
}

export interface KafkaEvent<T = unknown> {
  eventId: string;
  topic: KafkaTopic;
  timestamp: string;
  payload: T;
}

export interface SubscriptionCreatedPayload {
  subscriptionId: string;
  userId: string;
  planId: string;
  startDate: string;
  endDate: string;
}

export interface SubscriptionCancelledPayload {
  subscriptionId: string;
  userId: string;
  cancelledAt: string;
  reason?: string;
}

export interface InvoiceGeneratedPayload {
  invoiceId: string;
  subscriptionId: string;
  userId: string;
  amount: number;
  currency: string;
  dueDate: string;
}

export interface PaymentProcessedPayload {
  paymentId: string;
  invoiceId: string;
  userId: string;
  amount: number;
  currency: string;
  processedAt: string;
}

export interface PaymentFailedPayload {
  invoiceId: string;
  userId: string;
  amount: number;
  reason: string;
  failedAt: string;
}
