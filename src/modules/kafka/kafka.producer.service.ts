import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer, RecordMetadata } from 'kafkajs';
import { v4 as uuidv4 } from 'uuid';
import { KafkaEvent, KafkaTopic } from './kafka.events';

@Injectable()
export class KafkaProducerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaProducerService.name);
  private kafka: Kafka;
  private producer: Producer;

  constructor(private configService: ConfigService) {
    this.kafka = new Kafka({
      clientId: this.configService.get<string>('kafka.clientId'),
      brokers: this.configService.get<string[]>('kafka.brokers'),
      retry: {
        initialRetryTime: 300,
        retries: 8,
      },
    });
    this.producer = this.kafka.producer({
      allowAutoTopicCreation: true,
      transactionTimeout: 30000,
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
      await this.producer.connect();
      this.logger.log('Kafka producer connected');
    } catch (error) {
      this.logger.warn(`Kafka producer connection failed: ${error.message}`);
    }
  }

  async disconnect(): Promise<void> {
    await this.producer.disconnect();
    this.logger.log('Kafka producer disconnected');
  }

  async emit<T>(topic: KafkaTopic, payload: T): Promise<RecordMetadata[]> {
    const event: KafkaEvent<T> = {
      eventId: uuidv4(),
      topic,
      timestamp: new Date().toISOString(),
      payload,
    };

    try {
      const result = await this.producer.send({
        topic,
        messages: [
          {
            key: event.eventId,
            value: JSON.stringify(event),
            headers: {
              'event-type': topic,
              'correlation-id': event.eventId,
            },
          },
        ],
      });

      this.logger.debug(`Event emitted to topic ${topic}: ${event.eventId}`);
      return result;
    } catch (error) {
      this.logger.error(
        `Failed to emit event to topic ${topic}: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }

  async emitBatch<T>(
    topic: KafkaTopic,
    payloads: T[],
  ): Promise<RecordMetadata[]> {
    const messages = payloads.map((payload) => {
      const event: KafkaEvent<T> = {
        eventId: uuidv4(),
        topic,
        timestamp: new Date().toISOString(),
        payload,
      };
      return {
        key: event.eventId,
        value: JSON.stringify(event),
        headers: {
          'event-type': topic,
          'correlation-id': event.eventId,
        },
      };
    });

    return this.producer.send({ topic, messages });
  }
}
