import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  NotificationRequestedEvent,
  QUEUE_NAMES
} from '../../../../libs/contracts/src';
import { RabbitMqPublisherService } from '../../../../libs/rabbitmq/src';
import { CreateNotificationEventDto } from '../presentation/dto/create-notification-event.dto';
import { ProducerIdempotencyStore } from './producer-idempotency.store';

export interface EnqueueResult {
  eventId: string;
  eventType: string;
  status: 'queued';
  queue: string;
}

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);
  private readonly eventsQueue =
    process.env.RABBITMQ_EVENTS_QUEUE ?? QUEUE_NAMES.notificationEvents;

  constructor(
    private readonly publisher: RabbitMqPublisherService,
    private readonly idempotencyStore: ProducerIdempotencyStore
  ) {}

  async createNotificationEvent(
    dto: CreateNotificationEventDto,
    idempotencyKey?: string
  ): Promise<EnqueueResult> {
    const normalizedIdempotencyKey = idempotencyKey?.trim();
    const requestPayload = this.toRequestPayload(dto);

    if (normalizedIdempotencyKey) {
      const existing = await this.idempotencyStore.get(
        normalizedIdempotencyKey
      );

      if (existing) {
        const requestHash = this.idempotencyStore.hash(requestPayload);

        if (existing.requestHash !== requestHash) {
          throw new ConflictException(
            'Idempotency-Key was already used with a different request body'
          );
        }

        this.logger.warn(
          `Idempotent request skipped duplicate publish: ${normalizedIdempotencyKey}`
        );

        return existing.result;
      }
    }

    const event: NotificationRequestedEvent = {
      eventId: randomUUID(),
      eventType: 'notification.requested',
      occurredAt: new Date().toISOString(),
      payload: requestPayload
    };

    await this.publisher.publish(this.eventsQueue, event, {
      messageId: event.eventId
    });

    const result: EnqueueResult = {
      eventId: event.eventId,
      eventType: event.eventType,
      status: 'queued',
      queue: this.eventsQueue
    };

    if (normalizedIdempotencyKey) {
      await this.idempotencyStore.save(
        normalizedIdempotencyKey,
        requestPayload,
        result
      );
    }

    return result;
  }

  private toRequestPayload(
    dto: CreateNotificationEventDto
  ): NotificationRequestedEvent['payload'] {
    return {
      chatId: dto.chatId,
      title: dto.title,
      message: dto.message,
      metadata: dto.metadata ?? {}
    };
  }
}
