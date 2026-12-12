/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
export type Clock = () => number;

export type MessageKind = 'text' | 'light' | 'voice';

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
  takeSendToken(kind: MessageKind): boolean;
  acceptFrom(peerId: string, kind: MessageKind): boolean;
};

type PeerBuckets = {
  general: TokenBucket;
  light: TokenBucket;
  voice: TokenBucket;
};

const generalCapacity = 5;
const generalWindowMs = 5000;
const lightCapacity = 3;
const lightWindowMs = 10_000;
const voiceCapacity = 3;
const voiceWindowMs = 10_000;

function takeKind(buckets: PeerBuckets, kind: MessageKind): boolean {
  if (kind === 'light') {
    return buckets.light.take();
  }
  if (kind === 'voice') {
    return buckets.voice.take();
  }
  return true;
}

export function createRateLimiter(clock: Clock = Date.now): RateLimiter {
  const outbound = {
    general: new TokenBucket(generalCapacity, generalWindowMs, clock),
    light: new TokenBucket(lightCapacity, lightWindowMs, clock),
    voice: new TokenBucket(voiceCapacity, voiceWindowMs, clock),
  };
  const inbound = new Map<string, PeerBuckets>();

  return {
    takeSendToken(kind) {
      if (!outbound.general.take()) {
        return false;
      }
      return takeKind(outbound, kind);
    },

    acceptFrom(peerId, kind) {
      if (peerId.length === 0) {
        throw new Error('peer id must not be empty');
      }
      let buckets = inbound.get(peerId);
      if (buckets === undefined) {
        buckets = {
          general: new TokenBucket(generalCapacity, generalWindowMs, clock),
          light: new TokenBucket(lightCapacity, lightWindowMs, clock),
          voice: new TokenBucket(voiceCapacity, voiceWindowMs, clock),
        };
        inbound.set(peerId, buckets);
      }
      if (!buckets.general.take()) {
        return false;
      }
      return takeKind(buckets, kind);
    },
  };
}
