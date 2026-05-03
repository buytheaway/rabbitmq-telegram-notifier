import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { TelegramModule } from './telegram.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(TelegramModule);

  app.enableShutdownHooks();

  Logger.log('Telegram service started', 'Bootstrap');
}

void bootstrap();
