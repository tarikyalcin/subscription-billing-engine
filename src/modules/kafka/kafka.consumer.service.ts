import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Consumer, Kafka, EachMessagePayload } from 'kafkajs';
import { KafkaEvent, KafkaTopic } from './kafka.events';

type MessageHandler = (event: KafkaEvent) => Promise<void>;

@Injectable()
export class KafkaConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaConsumerService.name);
  private kafka: Kafka;
  private consumer: Consumer;
  private handlers = new Map<KafkaTopic, MessageHandler[]>();

  constructor(private configService: ConfigService) {
    this.kafka = new Kafka({
      clientId: this.configService.get<string>('kafka.clientId'),
      brokers: this.configService.get<string[]>('kafka.brokers'),
    });
    this.consumer = this.kafka.consumer({
      groupId: this.configService.get<string>('kafka.groupId'),
      sessionTimeout: 30000,
      heartbeatInterval: 3000,
    });
  }

  async onModuleInit(): Promise<void> {
    await this.connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.disconnect();
  }

  async connect(): Promise<void> {
    try {
      await this.consumer.connect();
      this.logger.log('Kafka consumer connected');
      await this.subscribeToTopics();
    } catch (error) {
      this.logger.warn(`Kafka consumer connection failed: ${error.message}`);
    }
  }

  async disconnect(): Promise<void> {
    await this.consumer.disconnect();
    this.logger.log('Kafka consumer disconnected');
  }

  subscribe(topic: KafkaTopic, handler: MessageHandler): void {
    if (!this.handlers.has(topic)) {
      this.handlers.set(topic, []);
    }
    this.handlers.get(topic).push(handler);
  }

  private async subscribeToTopics(): Promise<void> {
    const topics = Object.values(KafkaTopic);
    for (const topic of topics) {
      await this.consumer.subscribe({ topic, fromBeginning: false });
    }

    await this.consumer.run({
      eachMessage: async (payload: EachMessagePayload) => {
        await this.handleMessage(payload);
      },
    });
  }

  private async handleMessage(payload: EachMessagePayload): Promise<void> {
    const { topic, message } = payload;
    const value = message.value?.toString();
    if (!value) return;

    try {
      const event: KafkaEvent = JSON.parse(value);
      const handlers = this.handlers.get(topic as KafkaTopic) || [];

      this.logger.debug(
        `Processing event ${event.eventId} from topic ${topic}`,
      );

      await Promise.all(handlers.map((handler) => handler(event)));
    } catch (error) {
      this.logger.error(
        `Error processing message from topic ${topic}: ${error.message}`,
        error.stack,
      );
    }
  }
}
