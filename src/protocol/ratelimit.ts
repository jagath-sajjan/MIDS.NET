export type Clock = () => number;

export class TokenBucket {
  private tokens: number;
  private updatedAt: number;
  private readonly capacity: number;
  private readonly refillWindowMs: number;
  private readonly clock: Clock;

  constructor(capacity: number, refillWindowMs: number, clock: Clock = Date.now) {
    if (!Number.isSafeInteger(capacity) || capacity < 1) {
      throw new Error('token bucket capacity must be a positive integer');
    }
    if (!Number.isSafeInteger(refillWindowMs) || refillWindowMs < 1) {
      throw new Error('token bucket refill window must be a positive integer');
    }

    this.capacity = capacity;
    this.refillWindowMs = refillWindowMs;
    this.clock = clock;
    this.tokens = capacity;
    this.updatedAt = clock();
  }

  take(): boolean {
    const now = this.clock();
    const elapsed = Math.max(0, now - this.updatedAt);
    this.updatedAt = Math.max(this.updatedAt, now);
    this.tokens = Math.min(
      this.capacity,
      this.tokens + (elapsed * this.capacity) / this.refillWindowMs,
    );

    if (this.tokens < 1) {
      return false;
    }
    this.tokens -= 1;
    return true;
  }
}

export type RateLimiter = {
  takeSendToken(): boolean;
  acceptFrom(peerId: string): boolean;
};

export function createRateLimiter(clock: Clock = Date.now): RateLimiter {
  const outbound = new TokenBucket(10, 10_000, clock);
  const inbound = new Map<string, TokenBucket>();

  return {
    takeSendToken() {
      return outbound.take();
    },

    acceptFrom(peerId) {
      if (peerId.length === 0) {
        throw new Error('peer id must not be empty');
      }
      let bucket = inbound.get(peerId);
      if (bucket === undefined) {
        bucket = new TokenBucket(30, 10_000, clock);
        inbound.set(peerId, bucket);
      }
      return bucket.take();
    },
  };
}
