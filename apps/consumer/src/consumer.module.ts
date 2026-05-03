import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { IdempotencyModule } from '../../../libs/idempotency/src';
import {
  RabbitMqConsumerModule,
  RabbitMqPublisherModule
} from '../../../libs/rabbitmq/src';
import { EventsProcessorService } from './application/events-processor.service';
import { EventsConsumerRunner } from './infrastructure/events-consumer.runner';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true
    }),
    IdempotencyModule,
    RabbitMqConsumerModule,
    RabbitMqPublisherModule
  ],
  providers: [EventsProcessorService, EventsConsumerRunner]
})
export class ConsumerModule {}
