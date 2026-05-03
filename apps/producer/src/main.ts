import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ProducerModule } from './producer.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(ProducerModule);

  app.enableShutdownHooks();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true
    })
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('RabbitMQ Telegram Notifier Producer API')
    .setDescription('API for publishing notification events to RabbitMQ.')
    .setVersion('1.0.0')
    .addTag('events')
    .addTag('health')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  const port = Number(process.env.PRODUCER_PORT ?? 3000);

  await app.listen(port);

  Logger.log(`Producer API started on port ${port}`, 'Bootstrap');
}

void bootstrap();
