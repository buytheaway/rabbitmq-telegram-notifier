import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { IdempotencyModule } from '../../../libs/idempotency/src';
import { RabbitMqConsumerModule } from '../../../libs/rabbitmq/src';
import { TelegramNotificationProcessor } from './application/telegram-notification.processor';
import { TelegramApiService } from './infrastructure/telegram-api.service';
import { TelegramConsumerRunner } from './infrastructure/telegram-consumer.runner';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true
    }),
    IdempotencyModule,
    RabbitMqConsumerModule
  ],
  providers: [
    TelegramApiService,
    TelegramNotificationProcessor,
    TelegramConsumerRunner
  ]
})
export class TelegramModule {}
