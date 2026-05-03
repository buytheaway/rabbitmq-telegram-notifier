import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import * as amqp from 'amqplib';
import { RABBITMQ_RETRY_HEADER } from '../../contracts/src';
import { delay } from './delay';
import { rabbitMqConfigFromEnv } from './rabbitmq.config';

export type RabbitMessageHandler<TMessage> = (
  message: TMessage,
  rawMessage: amqp.ConsumeMessage
) => Promise<void>;

interface Subscription {
  queue: string;
  handler: RabbitMessageHandler<unknown>;
}

@Injectable()
export class RabbitMqConsumerService implements OnModuleDestroy {
  private readonly logger = new Logger(RabbitMqConsumerService.name);
  private readonly config = rabbitMqConfigFromEnv();

  private connection?: amqp.ChannelModel;
  private channel?: amqp.ConfirmChannel;
  private connectionPromise?: Promise<void>;
  private subscriptions: Subscription[] = [];
  private reconnectTimer?: NodeJS.Timeout;
  private reconnecting = false;
  private isClosing = false;

  async consume<TMessage>(
    queue: string,
    handler: RabbitMessageHandler<TMessage>
  ): Promise<void> {
    const subscription: Subscription = {
      queue,
      handler: handler as RabbitMessageHandler<unknown>
    };

    this.subscriptions.push(subscription);
    await this.startSubscription(subscription);
  }

  async onModuleDestroy(): Promise<void> {
    this.isClosing = true;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }

    await this.reset();
  }

  private async startSubscription(subscription: Subscription): Promise<void> {
    const channel = await this.getChannel();
    const retryQueue = this.retryQueueName(subscription.queue);

    await channel.assertQueue(subscription.queue, { durable: true });
    await channel.assertQueue(`${subscription.queue}.dlq`, { durable: true });
    await channel.assertQueue(retryQueue, {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': '',
        'x-dead-letter-routing-key': subscription.queue
      }
    });
    await channel.prefetch(this.config.prefetchCount);

    await channel.consume(
      subscription.queue,
      async (message) => {
        if (!message) {
          return;
        }

        const eventId = message.properties.messageId ?? 'unknown';
        const retryCount = Number(
          message.properties.headers?.[RABBITMQ_RETRY_HEADER] ?? 0
        );

        try {
          const payload = this.parseMessage(message);

          await subscription.handler(payload, message);

          channel.ack(message);
          this.logger.log(`Acked message ${eventId} from ${subscription.queue}`);
        } catch (error) {
          try {
            await this.handleFailure(
              subscription.queue,
              message,
              retryCount,
              error,
              channel
            );
          } catch (failureError) {
            this.logger.error(
              `Failed to retry/DLQ message ${eventId}: ${this.formatError(failureError)}`,
              failureError instanceof Error ? failureError.stack : undefined
            );

            try {
              channel.nack(message, false, true);
            } catch (nackError) {
              this.logger.error(
                `Failed to nack message ${eventId}: ${this.formatError(nackError)}`
              );
            }
          }
        }
      },
      { noAck: false }
    );

    this.logger.log(`Consumer started for queue ${subscription.queue}`);
  }

  private parseMessage<TMessage>(message: amqp.ConsumeMessage): TMessage {
    return JSON.parse(message.content.toString('utf8')) as TMessage;
  }

  private async handleFailure(
    queue: string,
    message: amqp.ConsumeMessage,
    retryCount: number,
    error: unknown,
    channel: amqp.ConfirmChannel
  ): Promise<void> {
    const eventId = message.properties.messageId ?? 'unknown';

    this.logger.error(
      `Message ${eventId} failed in ${queue}. Retry count: ${retryCount}. Error: ${this.formatError(error)}`,
      error instanceof Error ? error.stack : undefined
    );

    if (retryCount < this.config.messageRetryLimit) {
      const retryQueue = this.retryQueueName(queue);

      channel.sendToQueue(retryQueue, message.content, {
        persistent: true,
        contentType: message.properties.contentType ?? 'application/json',
        messageId: message.properties.messageId,
        expiration: String(this.config.messageRetryDelayMs),
        timestamp: Math.floor(Date.now() / 1000),
        headers: {
          ...(message.properties.headers ?? {}),
          [RABBITMQ_RETRY_HEADER]: retryCount + 1
        }
      });

      await channel.waitForConfirms();
      channel.ack(message);

      this.logger.warn(
        `Scheduled retry for message ${eventId} via ${retryQueue}. Next retry count: ${retryCount + 1}`
      );

      return;
    }

    const deadLetterQueue = `${queue}.dlq`;

    channel.sendToQueue(deadLetterQueue, message.content, {
      persistent: true,
      contentType: message.properties.contentType ?? 'application/json',
      messageId: message.properties.messageId,
      timestamp: Math.floor(Date.now() / 1000),
      headers: {
        ...(message.properties.headers ?? {}),
        failedAt: new Date().toISOString(),
        error: this.formatError(error),
        [RABBITMQ_RETRY_HEADER]: retryCount
      }
    });

    await channel.waitForConfirms();
    channel.ack(message);

    this.logger.warn(`Moved message ${eventId} to ${deadLetterQueue}`);
  }

  private async getChannel(): Promise<amqp.ConfirmChannel> {
    if (this.channel) {
      return this.channel;
    }

    await this.connectWithRetry();

    if (!this.channel) {
      throw new Error('RabbitMQ consumer channel is not available');
    }

    return this.channel;
  }

  private async connectWithRetry(): Promise<void> {
    if (this.connectionPromise) {
      return this.connectionPromise;
    }

    this.connectionPromise = this.createConnectionWithRetry();

    try {
      await this.connectionPromise;
    } finally {
      this.connectionPromise = undefined;
    }
  }

  private async createConnectionWithRetry(): Promise<void> {
    let lastError: unknown;

    for (
      let attempt = 1;
      attempt <= this.config.maxConnectionRetries;
      attempt += 1
    ) {
      try {
        this.connection = await amqp.connect(this.config.url);

        this.connection.on('error', (error) => {
          if (!this.isClosing) {
            this.logger.error(`RabbitMQ consumer connection error: ${this.formatError(error)}`);
          }
        });

        this.connection.on('close', () => {
          if (!this.isClosing) {
            this.logger.warn('RabbitMQ consumer connection closed');
          }

          this.channel = undefined;
          this.connection = undefined;
          this.scheduleReconnect();
        });

        this.channel = await this.connection.createConfirmChannel();

        this.channel.on('error', (error) => {
          if (!this.isClosing) {
            this.logger.error(`RabbitMQ consumer channel error: ${this.formatError(error)}`);
          }
        });

        this.channel.on('close', () => {
          if (!this.isClosing) {
            this.logger.warn('RabbitMQ consumer channel closed');
          }

          this.channel = undefined;
          this.scheduleReconnect();
        });

        this.logger.log('RabbitMQ consumer confirm channel connected');
        return;
      } catch (error) {
        lastError = error;

        this.logger.warn(
          `RabbitMQ consumer connect attempt ${attempt}/${this.config.maxConnectionRetries} failed: ${this.formatError(error)}`
        );

        if (attempt < this.config.maxConnectionRetries) {
          await delay(this.config.reconnectDelayMs);
        }
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error('RabbitMQ consumer connection failed');
  }

  private scheduleReconnect(): void {
    if (
      this.isClosing ||
      this.reconnecting ||
      this.subscriptions.length === 0
    ) {
      return;
    }

    this.reconnecting = true;

    this.reconnectTimer = setTimeout(async () => {
      if (this.isClosing) {
        return;
      }

      try {
        await this.reset();
        await this.connectWithRetry();

        for (const subscription of this.subscriptions) {
          await this.startSubscription(subscription);
        }

        this.logger.log('RabbitMQ consumer subscriptions restored');
      } catch (error) {
        this.logger.error(
          `RabbitMQ consumer reconnect failed: ${this.formatError(error)}`
        );
      } finally {
        this.reconnecting = false;

        if (!this.channel && !this.isClosing) {
          this.scheduleReconnect();
        }
      }
    }, this.config.reconnectDelayMs);
  }

  private async reset(): Promise<void> {
    const channel = this.channel;
    const connection = this.connection;

    this.channel = undefined;
    this.connection = undefined;

    try {
      await channel?.close();
    } catch {
      // Ignore close errors.
    }

    try {
      await connection?.close();
    } catch {
      // Ignore close errors.
    }
  }

  private retryQueueName(queue: string): string {
    return `${queue}.retry`;
  }

  private formatError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
