import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  QUEUE_NAMES,
  TelegramNotificationRequestedEvent
} from '../../../../libs/contracts/src';
import { RabbitMqConsumerService } from '../../../../libs/rabbitmq/src';
import { TelegramNotificationProcessor } from '../application/telegram-notification.processor';

@Injectable()
export class TelegramConsumerRunner implements OnModuleInit {
  private readonly logger = new Logger(TelegramConsumerRunner.name);
  private readonly telegramQueue =
    process.env.RABBITMQ_TELEGRAM_QUEUE ?? QUEUE_NAMES.telegramNotifications;

  constructor(
    private readonly consumer: RabbitMqConsumerService,
    private readonly processor: TelegramNotificationProcessor
  ) {}

  async onModuleInit(): Promise<void> {
    await this.consumer.consume<TelegramNotificationRequestedEvent>(
      this.telegramQueue,
      (event) => this.processor.handle(event)
    );

    this.logger.log(`Listening queue ${this.telegramQueue}`);
  }
}
