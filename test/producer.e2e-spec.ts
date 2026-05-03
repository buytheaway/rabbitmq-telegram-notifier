import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ProducerModule } from '../apps/producer/src/producer.module';
import { RabbitMqPublisherService } from '../libs/rabbitmq/src';

describe('Producer API e2e', () => {
  let app: INestApplication;
  const publishMock = jest.fn().mockResolvedValue(undefined);

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [ProducerModule]
    })
      .overrideProvider(RabbitMqPublisherService)
      .useValue({
        publish: publishMock
      })
      .compile();

    app = moduleFixture.createNestApplication();

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true
      })
    );

    await app.init();
  });

  afterEach(() => {
    publishMock.mockClear();
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /events/notification queues event', async () => {
    await request(app.getHttpServer())
      .post('/events/notification')
      .send({
        chatId: '123456789',
        title: 'E2E',
        message: 'Hello from e2e'
      })
      .expect(201)
      .expect((response) => {
        expect(response.body.status).toBe('queued');
        expect(response.body.eventId).toEqual(expect.any(String));
      });

    expect(publishMock).toHaveBeenCalledTimes(1);
  });

  it('POST /events/notification is idempotent with Idempotency-Key', async () => {
    const payload = {
      chatId: '123456789',
      title: 'E2E idempotent',
      message: 'Hello from e2e'
    };

    const firstResponse = await request(app.getHttpServer())
      .post('/events/notification')
      .set('Idempotency-Key', 'e2e-key-1')
      .send(payload)
      .expect(201);

    const secondResponse = await request(app.getHttpServer())
      .post('/events/notification')
      .set('Idempotency-Key', 'e2e-key-1')
      .send(payload)
      .expect(201);

    expect(secondResponse.body).toEqual(firstResponse.body);
    expect(publishMock).toHaveBeenCalledTimes(1);
  });

  it('POST /events/notification rejects conflicting Idempotency-Key payload', async () => {
    await request(app.getHttpServer())
      .post('/events/notification')
      .set('Idempotency-Key', 'e2e-key-2')
      .send({
        chatId: '123456789',
        title: 'E2E conflict',
        message: 'First body'
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/events/notification')
      .set('Idempotency-Key', 'e2e-key-2')
      .send({
        chatId: '123456789',
        title: 'E2E conflict',
        message: 'Second body'
      })
      .expect(409);

    expect(publishMock).toHaveBeenCalledTimes(1);
  });

  it('GET /health returns status', async () => {
    await request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect((response) => {
        expect(response.body.status).toBe('ok');
        expect(response.body.service).toBe('producer');
      });
  });
});
