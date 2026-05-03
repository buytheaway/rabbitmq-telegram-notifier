import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import type { EnqueueResult } from './events.service';

export interface ProducerIdempotencyRecord {
  key: string;
  requestHash: string;
  result: EnqueueResult;
  expiresAt: number;
}

@Injectable()
export class ProducerIdempotencyStore {
  private readonly records = new Map<string, ProducerIdempotencyRecord>();
  private readonly ttlMs = parsePositiveInt(
    process.env.IDEMPOTENCY_TTL_MS,
    86_400_000
  );

  async get(key: string): Promise<ProducerIdempotencyRecord | undefined> {
    this.cleanupExpired();
    return this.records.get(key);
  }

  async save(
    key: string,
    requestPayload: unknown,
    result: EnqueueResult
  ): Promise<void> {
    this.cleanupExpired();
    this.records.set(key, {
      key,
      requestHash: hashPayload(requestPayload),
      result,
      expiresAt: Date.now() + this.ttlMs
    });
  }

  hash(requestPayload: unknown): string {
    return hashPayload(requestPayload);
  }

  private cleanupExpired(): void {
    const now = Date.now();

    for (const [key, record] of this.records.entries()) {
      if (record.expiresAt <= now) {
        this.records.delete(key);
      }
    }
  }
}

function hashPayload(value: unknown): string {
  return createHash('sha256').update(stableStringify(value)).digest('hex');
}

function parsePositiveInt(
  value: string | undefined,
  fallback: number
): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }

  const entries = Object.entries(value as Record<string, unknown>).sort(
    ([leftKey], [rightKey]) => leftKey.localeCompare(rightKey)
  );

  return `{${entries
    .map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`)
    .join(',')}}`;
}
