export interface RabbitMqConfig {
  url: string;
  prefetchCount: number;
  maxConnectionRetries: number;
  reconnectDelayMs: number;
  messageRetryLimit: number;
  messageRetryDelayMs: number;
}

const parsePositiveInt = (
  value: string | undefined,
  fallback: number
): number => {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export const rabbitMqConfigFromEnv = (): RabbitMqConfig => ({
  url: process.env.RABBITMQ_URL ?? 'amqp://guest:guest@localhost:5672',
  prefetchCount: parsePositiveInt(process.env.RABBITMQ_PREFETCH, 5),
  maxConnectionRetries: parsePositiveInt(
    process.env.RABBITMQ_CONNECTION_RETRIES,
    30
  ),
  reconnectDelayMs: parsePositiveInt(
    process.env.RABBITMQ_RECONNECT_DELAY_MS,
    2_000
  ),
  messageRetryLimit: parsePositiveInt(
    process.env.RABBITMQ_MESSAGE_RETRY_LIMIT,
    3
  ),
  messageRetryDelayMs: parsePositiveInt(
    process.env.RABBITMQ_MESSAGE_RETRY_DELAY_MS,
    1_000
  )
});
