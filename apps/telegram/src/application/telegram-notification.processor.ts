import { Injectable, Logger } from '@nestjs/common';
import { TelegramNotificationRequestedEvent } from '../../../../libs/contracts/src';
import { InMemoryIdempotencyStore } from '../../../../libs/idempotency/src';
import { TelegramApiService } from '../infrastructure/telegram-api.service';

@Injectable()
export class TelegramNotificationProcessor {
  private readonly logger = new Logger(TelegramNotificationProcessor.name);

  constructor(
    private readonly telegramApi: TelegramApiService,
    private readonly idempotencyStore: InMemoryIdempotencyStore
  ) {}

  async handle(event: TelegramNotificationRequestedEvent): Promise<void> {
    this.validate(event);

    if (await this.idempotencyStore.has(event.eventId)) {
      this.logger.warn(`Duplicate Telegram event skipped: ${event.eventId}`);
      return;
    }

    await this.telegramApi.sendMessage(event.payload);
    await this.idempotencyStore.markProcessed(event.eventId);

    this.logger.log(`Telegram event ${event.eventId} processed successfully`);
  }

  private validate(event: TelegramNotificationRequestedEvent): void {
    if (!event.eventId) {
      throw new Error('eventId is required');
    }

    if (event.eventType !== 'telegram.notification.requested') {
      throw new Error(`Unsupported eventType: ${event.eventType}`);
    }

    if (!event.payload?.chatId) {
      throw new Error('payload.chatId is required');
    }

    if (!event.payload?.text) {
      throw new Error('payload.text is required');
    }
  }
}
