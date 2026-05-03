export const QUEUE_NAMES = {
  notificationEvents: 'notification.events',
  telegramNotifications: 'telegram.notifications'
} as const;

export const RABBITMQ_RETRY_HEADER = 'x-retry-count';
