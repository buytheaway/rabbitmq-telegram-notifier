import {
  NotificationRequestedEvent,
  TelegramNotificationRequestedEvent
} from '../../../../libs/contracts/src';
import { InMemoryIdempotencyStore } from '../../../../libs/idempotency/src';
import { RabbitMqPublisherService } from '../../../../libs/rabbitmq/src';
import { EventsProcessorService } from './events-processor.service';

describe('EventsProcessorService', () => {
  let publisher: RabbitMqPublisherService;
  let service: EventsProcessorService;

  beforeEach(() => {
    publisher = {
      publish: jest.fn().mockResolvedValue(undefined)
    } as unknown as RabbitMqPublisherService;

    service = new EventsProcessorService(
      publisher,
      new InMemoryIdempotencyStore()
    );
  });

  it('publishes Telegram notification task for a valid event', async () => {
    const event = createNotificationEvent();

    await service.handle(event);

    expect(publisher.publish).toHaveBeenCalledTimes(1);

    const [queue, telegramEvent, options] = (
      publisher.publish as unknown as jest.Mock
    ).mock.calls[0] as [
      string,
      TelegramNotificationRequestedEvent,
      { messageId: string }
    ];

    expect(queue).toBe('telegram.notifications');
    expect(telegramEvent.eventId).toBe(event.eventId);
    expect(telegramEvent.eventType).toBe('telegram.notification.requested');
    expect(telegramEvent.payload.chatId).toBe(event.payload.chatId);
    expect(telegramEvent.payload.text).toContain(event.payload.title);
    expect(options.messageId).toBe(event.eventId);
  });

  it('skips duplicate events after first successful processing', async () => {
    const event = createNotificationEvent();

    await service.handle(event);
    await service.handle(event);

    expect(publisher.publish).toHaveBeenCalledTimes(1);
  });

  it('rejects unsupported event types', async () => {
    const event = {
      ...createNotificationEvent(),
      eventType: 'unknown.event'
    };

    await expect(service.handle(event)).rejects.toThrow(
      'Unsupported eventType: unknown.event'
    );
  });
});

function createNotificationEvent(): NotificationRequestedEvent {
  return {
    eventId: 'event-1',
    eventType: 'notification.requested',
    occurredAt: '2026-05-03T00:00:00.000Z',
    payload: {
      chatId: '123456789',
      title: 'Test title',
      message: 'Test message',
      metadata: { source: 'unit-test' }
    }
  };
}
