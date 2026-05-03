import { Logger } from '@nestjs/common';
import * as amqp from 'amqplib';
import { RABBITMQ_RETRY_HEADER } from '../../contracts/src';
import { RabbitMqConsumerService } from './rabbitmq-consumer.service';

type ConsumerServiceInternals = {
  handleFailure(
    queue: string,
    message: amqp.ConsumeMessage,
    retryCount: number,
    error: unknown,
    channel: amqp.ConfirmChannel
  ): Promise<void>;
};

describe('RabbitMqConsumerService', () => {
  let service: ConsumerServiceInternals;
  let channel: amqp.ConfirmChannel;

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();

    service = new RabbitMqConsumerService() as unknown as ConsumerServiceInternals;
    channel = {
      sendToQueue: jest.fn(),
      waitForConfirms: jest.fn().mockResolvedValue(undefined),
      ack: jest.fn()
    } as unknown as amqp.ConfirmChannel;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('schedules failed messages to retry queue with TTL', async () => {
    const message = createMessage();

    await service.handleFailure(
      'notification.events',
      message,
      0,
      new Error('temporary failure'),
      channel
    );

    expect(channel.sendToQueue).toHaveBeenCalledWith(
      'notification.events.retry',
      message.content,
      expect.objectContaining({
        messageId: 'event-1',
        expiration: '1000',
        headers: expect.objectContaining({
          [RABBITMQ_RETRY_HEADER]: 1
        })
      })
    );
    expect(channel.waitForConfirms).toHaveBeenCalledTimes(1);
    expect(channel.ack).toHaveBeenCalledWith(message);
  });

  it('moves failed messages to DLQ after retry limit', async () => {
    const message = createMessage();

    await service.handleFailure(
      'notification.events',
      message,
      3,
      new Error('permanent failure'),
      channel
    );

    expect(channel.sendToQueue).toHaveBeenCalledWith(
      'notification.events.dlq',
      message.content,
      expect.objectContaining({
        messageId: 'event-1',
        headers: expect.objectContaining({
          error: 'permanent failure',
          [RABBITMQ_RETRY_HEADER]: 3
        })
      })
    );
    expect(channel.waitForConfirms).toHaveBeenCalledTimes(1);
    expect(channel.ack).toHaveBeenCalledWith(message);
  });
});

function createMessage(): amqp.ConsumeMessage {
  return {
    content: Buffer.from(JSON.stringify({ eventId: 'event-1' })),
    properties: {
      messageId: 'event-1',
      contentType: 'application/json',
      headers: {}
    }
  } as amqp.ConsumeMessage;
}
