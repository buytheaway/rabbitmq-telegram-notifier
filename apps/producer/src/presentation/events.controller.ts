import { Body, Controller, Get, Headers, Post } from '@nestjs/common';
import {
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiTags
} from '@nestjs/swagger';
import { EventsService } from '../application/events.service';
import { CreateNotificationEventDto } from './dto/create-notification-event.dto';

@ApiTags('events')
@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post('notification')
  @ApiOperation({
    summary: 'Publish notification event to RabbitMQ'
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description:
      'Optional unique key for HTTP client retries. Reusing the same key with the same body returns the original result without publishing a duplicate.'
  })
  @ApiBody({ type: CreateNotificationEventDto })
  @ApiCreatedResponse({
    description: 'Event queued successfully.',
    schema: {
      example: {
        eventId: '7bdfc4bd-40af-4bd3-9a26-458d363a0d10',
        eventType: 'notification.requested',
        status: 'queued',
        queue: 'notification.events'
      }
    }
  })
  @ApiConflictResponse({
    description:
      'The Idempotency-Key was already used with a different request body.'
  })
  createNotification(
    @Body() dto: CreateNotificationEventDto,
    @Headers('idempotency-key') idempotencyKey?: string
  ) {
    return this.eventsService.createNotificationEvent(dto, idempotencyKey);
  }
}

@ApiTags('health')
@Controller()
export class HealthController {
  @Get('health')
  @ApiOperation({ summary: 'Health check' })
  @ApiOkResponse({
    schema: {
      example: {
        status: 'ok',
        service: 'producer'
      }
    }
  })
  health() {
    return {
      status: 'ok',
      service: 'producer',
      timestamp: new Date().toISOString()
    };
  }
}
