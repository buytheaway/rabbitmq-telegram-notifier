import { Injectable, Logger } from '@nestjs/common';
import {
  NotificationRequestedEvent,
  QUEUE_NAMES,
  TelegramNotificationRequestedEvent
} from '../../../../libs/contracts/src';
import { InMemoryIdempotencyStore } from '../../../../libs/idempotency/src';
import { RabbitMqPublisherService } from '../../../../libs/rabbitmq/src';

@Injectable()
export class EventsProcessorService {
  private readonly logger = new Logger(EventsProcessorService.name);
  private readonly telegramQueue =
    process.env.RABBITMQ_TELEGRAM_QUEUE ?? QUEUE_NAMES.telegramNotifications;

  constructor(
    private readonly publisher: RabbitMqPublisherService,
    private readonly idempotencyStore: InMemoryIdempotencyStore
  ) {}

  async handle(event: NotificationRequestedEvent): Promise<void> {
    this.validate(event);

    if (await this.idempotencyStore.has(event.eventId)) {
      this.logger.warn(`Duplicate event skipped: ${event.eventId}`);
      return;
    }

    const telegramEvent: TelegramNotificationRequestedEvent = {
      eventId: event.eventId,
      eventType: 'telegram.notification.requested',
      occurredAt: new Date().toISOString(),
      payload: {
        chatId: event.payload.chatId,
        parseMode: 'HTML',
        text: this.buildTelegramMessage(event)
      }
    };

    await this.publisher.publish(this.telegramQueue, telegramEvent, {
      messageId: telegramEvent.eventId
    });

    await this.idempotencyStore.markProcessed(event.eventId);

    this.logger.log(
      `Notification event ${event.eventId} processed and published to ${this.telegramQueue}`
    );
  }

  private validate(event: NotificationRequestedEvent): void {
    if (!event.eventId) {
      throw new Error('eventId is required');
    }

    if (event.eventType !== 'notification.requested') {
      throw new Error(`Unsupported eventType: ${event.eventType}`);
    }

    if (!event.payload?.chatId) {
      throw new Error('payload.chatId is required');
    }

    if (!event.payload?.title) {
      throw new Error('payload.title is required');
    }

    if (!event.payload?.message) {
      throw new Error('payload.message is required');
    }
  }

  private buildTelegramMessage(event: NotificationRequestedEvent): string {
    const title = escapeHtml(event.payload.title);
    const message = escapeHtml(event.payload.message);
    const eventId = escapeHtml(event.eventId);
    const occurredAt = escapeHtml(event.occurredAt);

    return [
      `🔔 <b>${title}</b>`,
      '',
      message,
      '',
      `<b>Event ID:</b> <code>${eventId}</code>`,
      `<b>Occurred at:</b> <code>${occurredAt}</code>`
    ].join('\n');
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
