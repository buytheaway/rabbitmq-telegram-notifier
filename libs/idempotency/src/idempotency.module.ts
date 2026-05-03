import { Module } from '@nestjs/common';
import { InMemoryIdempotencyStore } from './in-memory-idempotency.store';

@Module({
  providers: [InMemoryIdempotencyStore],
  exports: [InMemoryIdempotencyStore]
})
export class IdempotencyModule {}
