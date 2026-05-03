import { TelegramApiService } from './telegram-api.service';

describe('TelegramApiService', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = {
      ...originalEnv,
      TELEGRAM_DRY_RUN: 'true',
      TELEGRAM_BOT_TOKEN: ''
    };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('does not require token in dry-run mode', async () => {
    const service = new TelegramApiService();

    await expect(
      service.sendMessage({
        chatId: '123456789',
        text: 'Hello',
        parseMode: 'HTML'
      })
    ).resolves.toBeUndefined();
  });
});
