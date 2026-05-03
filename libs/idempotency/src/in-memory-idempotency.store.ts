import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class InMemoryIdempotencyStore {
  private readonly logger = new Logger(InMemoryIdempotencyStore.name);
  private readonly processed = new Map<string, number>();
  private readonly ttlMs = parsePositiveInt(
    process.env.IDEMPOTENCY_TTL_MS,
    86_400_000
  );

  async has(eventId: string): Promise<boolean> {
    this.cleanupExpired();
    return this.processed.has(eventId);
  }

  async markProcessed(eventId: string): Promise<void> {
    this.cleanupExpired();
    this.processed.set(eventId, Date.now() + this.ttlMs);
    this.logger.debug(`Marked event as processed: ${eventId}`);
  }

  private cleanupExpired(): void {
    const now = Date.now();

    for (const [eventId, expiresAt] of this.processed.entries()) {
      if (expiresAt <= now) {
        this.processed.delete(eventId);
      }
    }
  }
}

function parsePositiveInt(
  value: string | undefined,
  fallback: number
): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
