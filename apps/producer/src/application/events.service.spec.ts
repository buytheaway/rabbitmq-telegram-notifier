import { RabbitMqPublisherService } from '../../../../libs/rabbitmq/src';
import { EventsService } from './events.service';
import { ProducerIdempotencyStore } from './producer-idempotency.store';

describe('EventsService', () => {
  let publisher: RabbitMqPublisherService;
  let service: EventsService;

  beforeEach(() => {
    publisher = {
      publish: jest.fn().mockResolvedValue(undefined)
    } as unknown as RabbitMqPublisherService;

    service = new EventsService(publisher, new ProducerIdempotencyStore());
  });

  it('publishes notification event with generated eventId', async () => {
    const result = await service.createNotificationEvent({
      chatId: '123456789',
      title: 'Test',
      message: 'Hello',
      metadata: { source: 'unit-test' }
    });

    expect(result.status).toBe('queued');
    expect(result.eventId).toEqual(expect.any(String));
    expect(publisher.publish).toHaveBeenCalledTimes(1);

    const [queue, event, options] = (
      publisher.publish as unknown as jest.Mock
    ).mock.calls[0];

    expect(queue).toBe('notification.events');
    expect(event.eventId).toBe(result.eventId);
    expect(event.eventType).toBe('notification.requested');
    expect(options.messageId).toBe(result.eventId);
  });

  it('does not publish duplicate request with the same Idempotency-Key', async () => {
    const dto = {
      chatId: '123456789',
      title: 'Test',
      message: 'Hello',
      metadata: { source: 'unit-test' }
    };

    const firstResult = await service.createNotificationEvent(
      dto,
      'request-key-1'
    );
    const secondResult = await service.createNotificationEvent(
      dto,
      'request-key-1'
    );

    expect(secondResult).toEqual(firstResult);
    expect(publisher.publish).toHaveBeenCalledTimes(1);
  });

  it('rejects an Idempotency-Key reused with a different body', async () => {
    await service.createNotificationEvent(
      {
        chatId: '123456789',
        title: 'Test',
        message: 'Hello'
      },
      'request-key-2'
    );

    await expect(
      service.createNotificationEvent(
        {
          chatId: '123456789',
          title: 'Test',
          message: 'Different text'
        },
        'request-key-2'
      )
    ).rejects.toThrow(
      'Idempotency-Key was already used with a different request body'
    );

    expect(publisher.publish).toHaveBeenCalledTimes(1);
  });
});
