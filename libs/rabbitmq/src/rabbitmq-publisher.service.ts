import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import * as amqp from 'amqplib';
import { delay } from './delay';
import { rabbitMqConfigFromEnv } from './rabbitmq.config';

export interface PublishMessageOptions {
  messageId?: string;
  headers?: Record<string, unknown>;
}

@Injectable()
export class RabbitMqPublisherService implements OnModuleDestroy {
  private readonly logger = new Logger(RabbitMqPublisherService.name);
  private readonly config = rabbitMqConfigFromEnv();

  private connection?: amqp.ChannelModel;
  private channel?: amqp.ConfirmChannel;
  private connectionPromise?: Promise<void>;
  private isClosing = false;

  async publish(
    queue: string,
    message: unknown,
    options: PublishMessageOptions = {}
  ): Promise<void> {
    const body = this.serialize(message);
    let lastError: unknown;

    for (
      let attempt = 1;
      attempt <= this.config.maxConnectionRetries;
      attempt += 1
    ) {
      try {
        const channel = await this.getChannel();

        await channel.assertQueue(queue, { durable: true });

        channel.sendToQueue(queue, body, {
          persistent: true,
          contentType: 'application/json',
          messageId: options.messageId,
          timestamp: Math.floor(Date.now() / 1000),
          headers: options.headers ?? {}
        });

        await channel.waitForConfirms();

        this.logger.log(
          `Published message ${options.messageId ?? 'without-id'} to ${queue}`
        );

        return;
      } catch (error) {
        lastError = error;

        this.logger.warn(
          `Publish attempt ${attempt}/${this.config.maxConnectionRetries} failed: ${this.formatError(error)}`
        );

        await this.reset();

        if (attempt < this.config.maxConnectionRetries) {
          await delay(this.config.reconnectDelayMs);
        }
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error(`Failed to publish message to ${queue}`);
  }

  async onModuleDestroy(): Promise<void> {
    this.isClosing = true;
    await this.reset();
  }

  private serialize(message: unknown): Buffer {
    const serialized = JSON.stringify(message);

    if (serialized === undefined) {
      throw new Error('Message is not JSON serializable');
    }

    return Buffer.from(serialized, 'utf8');
  }

  private async getChannel(): Promise<amqp.ConfirmChannel> {
    if (this.channel) {
      return this.channel;
    }

    await this.connectWithRetry();

    if (!this.channel) {
      throw new Error('RabbitMQ confirm channel is not available');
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
            this.logger.error(`RabbitMQ publisher connection error: ${this.formatError(error)}`);
          }
        });

        this.connection.on('close', () => {
          if (!this.isClosing) {
            this.logger.warn('RabbitMQ publisher connection closed');
          }

          this.channel = undefined;
          this.connection = undefined;
        });

        this.channel = await this.connection.createConfirmChannel();

        this.channel.on('error', (error) => {
          if (!this.isClosing) {
            this.logger.error(`RabbitMQ publisher channel error: ${this.formatError(error)}`);
          }
        });

        this.channel.on('close', () => {
          if (!this.isClosing) {
            this.logger.warn('RabbitMQ publisher channel closed');
          }

          this.channel = undefined;
        });

        this.logger.log('RabbitMQ publisher confirm channel connected');
        return;
      } catch (error) {
        lastError = error;

        this.logger.warn(
          `RabbitMQ publisher connect attempt ${attempt}/${this.config.maxConnectionRetries} failed: ${this.formatError(error)}`
        );

        if (attempt < this.config.maxConnectionRetries) {
          await delay(this.config.reconnectDelayMs);
        }
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error('RabbitMQ publisher connection failed');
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

  private formatError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
