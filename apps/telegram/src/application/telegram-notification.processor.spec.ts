import { TelegramNotificationRequestedEvent } from '../../../../libs/contracts/src';
import { InMemoryIdempotencyStore } from '../../../../libs/idempotency/src';
import { TelegramNotificationProcessor } from './telegram-notification.processor';
import { TelegramApiService } from '../infrastructure/telegram-api.service';

describe('TelegramNotificationProcessor', () => {
  let telegramApi: TelegramApiService;
  let processor: TelegramNotificationProcessor;

  beforeEach(() => {
    telegramApi = {
      sendMessage: jest.fn().mockResolvedValue(undefined)
    } as unknown as TelegramApiService;

    processor = new TelegramNotificationProcessor(
      telegramApi,
      new InMemoryIdempotencyStore()
    );
  });

  it('sends Telegram message for a valid event', async () => {
    const event = createTelegramEvent();

    await processor.handle(event);

    expect(telegramApi.sendMessage).toHaveBeenCalledTimes(1);
    expect(telegramApi.sendMessage).toHaveBeenCalledWith(event.payload);
  });

  it('skips duplicate Telegram events after first successful processing', async () => {
    const event = createTelegramEvent();

    await processor.handle(event);
    await processor.handle(event);

    expect(telegramApi.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('rejects unsupported event types', async () => {
    const event = {
      ...createTelegramEvent(),
      eventType: 'unknown.event'
    };

    await expect(processor.handle(event)).rejects.toThrow(
      'Unsupported eventType: unknown.event'
    );
  });
});

function createTelegramEvent(): TelegramNotificationRequestedEvent {
  return {
    eventId: 'event-1',
    eventType: 'telegram.notification.requested',
    occurredAt: '2026-05-03T00:00:00.000Z',
    payload: {
      chatId: '123456789',
      text: 'Test message',
      parseMode: 'HTML'
    }
  };
}
