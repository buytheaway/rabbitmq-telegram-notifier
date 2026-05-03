import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  NotificationRequestedEvent,
  QUEUE_NAMES
} from '../../../../libs/contracts/src';
import { RabbitMqConsumerService } from '../../../../libs/rabbitmq/src';
import { EventsProcessorService } from '../application/events-processor.service';

@Injectable()
export class EventsConsumerRunner implements OnModuleInit {
  private readonly logger = new Logger(EventsConsumerRunner.name);
  private readonly eventsQueue =
    process.env.RABBITMQ_EVENTS_QUEUE ?? QUEUE_NAMES.notificationEvents;

  constructor(
    private readonly consumer: RabbitMqConsumerService,
    private readonly processor: EventsProcessorService
  ) {}

  async onModuleInit(): Promise<void> {
    await this.consumer.consume<NotificationRequestedEvent>(
      this.eventsQueue,
      (event) => this.processor.handle(event)
    );

    this.logger.log(`Listening queue ${this.eventsQueue}`);
  }
}
