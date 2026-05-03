import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RabbitMqPublisherModule } from '../../../libs/rabbitmq/src';
import { EventsService } from './application/events.service';
import { ProducerIdempotencyStore } from './application/producer-idempotency.store';
import { EventsController, HealthController } from './presentation/events.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true
    }),
    RabbitMqPublisherModule
  ],
  controllers: [EventsController, HealthController],
  providers: [EventsService, ProducerIdempotencyStore]
})
export class ProducerModule {}
