import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { TelegramNotificationPayload } from '../../../../libs/contracts/src';

interface TelegramApiResponse {
  ok: boolean;
  description?: string;
  result?: unknown;
}

@Injectable()
export class TelegramApiService {
  private readonly logger = new Logger(TelegramApiService.name);
  private readonly token = process.env.TELEGRAM_BOT_TOKEN;
  private readonly dryRun =
    (process.env.TELEGRAM_DRY_RUN ?? 'true').toLowerCase() !== 'false';

  async sendMessage(payload: TelegramNotificationPayload): Promise<void> {
    if (this.dryRun) {
      this.logger.log(
        `[DRY RUN] Telegram message to ${payload.chatId}: ${payload.text}`
      );
      return;
    }

    if (!this.token) {
      throw new Error(
        'TELEGRAM_BOT_TOKEN is required when TELEGRAM_DRY_RUN=false'
      );
    }

    const response = await axios.post<TelegramApiResponse>(
      `https://api.telegram.org/bot${this.token}/sendMessage`,
      {
        chat_id: payload.chatId,
        text: payload.text,
        parse_mode: payload.parseMode ?? 'HTML'
      },
      {
        timeout: 10_000
      }
    );

    if (!response.data.ok) {
      throw new Error(
        `Telegram API error: ${response.data.description ?? 'unknown error'}`
      );
    }

    this.logger.log(`Telegram message sent to ${payload.chatId}`);
  }
}
