# nestjs-rabbitmq-telegram-notifier

Микросервисная архитектура на Nest.js:

- `producer` — HTTP API, принимает событие и публикует его в RabbitMQ.
- `consumer` — получает событие из RabbitMQ, обрабатывает его, проверяет идемпотентность и публикует задачу на Telegram-уведомление.
- `telegram` — получает задачу из RabbitMQ и отправляет сообщение через Telegram Bot API.
- `rabbitmq` — брокер сообщений.

## Что реализовано

- Producer / Consumer сервисы.
- JSON-сериализация сообщений.
- `eventId` через `crypto.randomUUID()`.
- HTTP-идемпотентность Producer API через `Idempotency-Key`.
- Идемпотентность на уровне worker-сервисов через in-memory store.
- Publisher confirms через RabbitMQ confirm channel.
- Manual ack.
- Retry обработки через отдельную retry queue с TTL.
- DLQ: `<queue>.dlq`.
- Логирование успешных и неуспешных обработок.
- Telegram dry-run режим.
- Swagger для Producer API.
- Docker Compose.
- Jest unit/e2e тесты.

> Для production in-memory idempotency store лучше заменить на Redis, PostgreSQL или другую постоянную storage-систему.

## Быстрый запуск через Docker

```powershell
Copy-Item .env.example .env
docker compose up --build
```

Producer API:

```text
http://localhost:3000
```

Swagger:

```text
http://localhost:3000/docs
```

RabbitMQ Management UI:

```text
http://localhost:15672
```

Логин/пароль RabbitMQ:

```text
guest / guest
```

## Проверка отправки события

По умолчанию `TELEGRAM_DRY_RUN=true`, поэтому Telegram-сервис не будет реально отправлять сообщение, а выведет его в лог.

```powershell
$body = @{
  chatId = "123456789"
  title = "Demo notification"
  message = "Message from Nest.js + RabbitMQ"
  metadata = @{
    source = "manual-test"
  }
} | ConvertTo-Json

Invoke-RestMethod `
  -Method Post `
  -Uri "http://localhost:3000/events/notification" `
  -ContentType "application/json" `
  -Headers @{ "Idempotency-Key" = "manual-test-1" } `
  -Body $body
```

Повторный запрос с тем же `Idempotency-Key` и тем же body вернёт исходный результат без повторной публикации в RabbitMQ. Если тот же ключ использовать с другим body, API вернёт `409 Conflict`.

## Реальная отправка в Telegram

1. Создай бота через BotFather.
2. Укажи токен в `.env`.
3. Укажи реальный `chatId`.
4. Поставь `TELEGRAM_DRY_RUN=false`.

```env
TELEGRAM_DRY_RUN=false
TELEGRAM_BOT_TOKEN=123456:your-token
```

Перезапусти сервисы:

```powershell
docker compose up --build
```

## Локальный запуск без Docker-сервисов приложения

RabbitMQ всё равно должен быть запущен.

```powershell
npm install
npm run build
npm run start:dev
```

## Тесты

```powershell
npm test
npm run test:e2e
```

## Очереди

- `notification.events` — события от Producer к Consumer.
- `telegram.notifications` — события от Consumer к Telegram service.
- `notification.events.retry` — отложенные retry для notification events.
- `telegram.notifications.retry` — отложенные retry для Telegram events.
- `notification.events.dlq` — dead-letter queue для неуспешных notification events.
- `telegram.notifications.dlq` — dead-letter queue для неуспешных Telegram events.
