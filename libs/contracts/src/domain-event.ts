export interface DomainEvent<TPayload extends Record<string, unknown>> {
  eventId: string;
  eventType: string;
  occurredAt: string;
  payload: TPayload;
}

export interface NotificationRequestedPayload extends Record<string, unknown> {
  chatId: string;
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
}

export interface TelegramNotificationPayload extends Record<string, unknown> {
  chatId: string;
  text: string;
  parseMode?: 'HTML' | 'MarkdownV2';
}

export type NotificationRequestedEvent = DomainEvent<NotificationRequestedPayload>;

export type TelegramNotificationRequestedEvent =
  DomainEvent<TelegramNotificationPayload>;
