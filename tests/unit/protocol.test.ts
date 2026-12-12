import { describe, expect, it } from 'vitest';
import { deriveEncryptionKey } from '../../src/core/crypto/kdf.ts';
import { createEnvelopeChannel } from '../../src/protocol/envelope.ts';
import { createRateLimiter, TokenBucket } from '../../src/protocol/ratelimit.ts';
import { protocolSchema } from '../../src/protocol/schema.ts';

const secret = new Uint8Array(32).fill(17);
const topic = 'mids:room-test';

async function channels() {
  const key = await deriveEncryptionKey(secret);
  return {
    sender: createEnvelopeChannel(topic, key),
    receiver: createEnvelopeChannel(topic, key),
  };
}

describe('protocol schema', () => {
  it('accepts msg, mode, signal, and sys payload variants', () => {
    expect(protocolSchema.safeParse({ type: 'msg', text: 'hello' }).success).toBe(true);
    expect(protocolSchema.safeParse({ type: 'msg', text: 'hello', channel: 'light' }).success).toBe(
      true,
    );
    expect(protocolSchema.safeParse({ type: 'mode', channel: 'tap' }).success).toBe(true);
    expect(protocolSchema.safeParse({ type: 'mode', channel: 'telegraph' }).success).toBe(false);
    expect(
      protocolSchema.safeParse({
        type: 'mode',
        code: 'vigenere',
        output: 'light',
        key: 'LEMON',
      }).success,
    ).toBe(true);
    expect(
      protocolSchema.safeParse({
        type: 'msg',
        text: 'LXFOPVEFRNHR',
        code: 'vigenere',
        output: 'text',
        key: 'LEMON',
      }).success,
    ).toBe(true);
    expect(
      protocolSchema.safeParse({ type: 'mode', code: 'telegraph', output: 'text' }).success,
    ).toBe(false);
    expect(protocolSchema.safeParse({ type: 'msg', text: 'hello', code: 'base64' }).success).toBe(
      false,
    );
    expect(
      protocolSchema.safeParse({
        type: 'signal',
        description: { type: 'offer', sdp: 'v=0' },
        candidates: [
          {
            candidate: 'candidate:1',
            sdpMid: 'audio',
            sdpMLineIndex: 0,
          },
        ],
      }).success,
    ).toBe(true);
    expect(protocolSchema.safeParse({ type: 'sys', event: 'connected' }).success).toBe(true);
  });

  it('rejects malformed signal candidate arrays', () => {
    const invalid = protocolSchema.safeParse({
      type: 'signal',
      description: { type: 'offer', sdp: 'v=0' },
      candidates: { candidate: 'candidate:1' },
    });
    expect(invalid.success).toBe(false);
    expect(
      protocolSchema.safeParse({
        type: 'signal',
        description: { type: 'offer', sdp: 'v=0' },
        candidates: Array.from({ length: 65 }, () => ({
          candidate: 'candidate:1',
          sdpMid: null,
          sdpMLineIndex: null,
        })),
      }).success,
    ).toBe(false);
  });
});

describe('encrypted envelopes', () => {
  it('round trips payloads and binds the topic and sequence as aad', async () => {
    const { sender, receiver } = await channels();
    const payload = { type: 'msg' as const, text: 'encrypted hello' };
    const raw = await sender.encode(payload);

    await expect(receiver.decode(raw)).resolves.toEqual(payload);
    await expect(receiver.decode(raw)).rejects.toThrow('unexpected envelope sequence');

    const sameKey = await deriveEncryptionKey(secret);
    const wrongTopicSender = createEnvelopeChannel(topic, sameKey);
    const otherTopic = createEnvelopeChannel('mids:other-room', sameKey);
    const firstSequence = await wrongTopicSender.encode(payload);
    await expect(otherTopic.decode(firstSequence)).rejects.toThrow('unable to open envelope');
  });

  it('rejects replayed, skipped, wrong version, and malformed envelopes', async () => {
    const { sender, receiver } = await channels();
    const raw = await sender.encode({ type: 'sys', event: 'connected' });
    const envelope = JSON.parse(raw) as Record<string, unknown>;

    await expect(receiver.decode(JSON.stringify({ ...envelope, seq: 2 }))).rejects.toThrow(
      'unexpected envelope sequence',
    );
    await expect(receiver.decode(JSON.stringify({ ...envelope, v: 2 }))).rejects.toThrow(
      'unsupported envelope version',
    );
    await expect(receiver.decode('{')).rejects.toThrow('invalid envelope');
    await expect(receiver.decode('x'.repeat(6001))).rejects.toThrow(
      'envelope exceeds maximum size',
    );

    await expect(receiver.decode(raw)).resolves.toEqual({ type: 'sys', event: 'connected' });
    await expect(receiver.decode(raw)).rejects.toThrow('unexpected envelope sequence');
  });

  it('rejects invalid and oversized payloads without consuming sequence numbers', async () => {
    const { sender, receiver } = await channels();
    await expect(sender.encode({ type: 'msg', text: 'x'.repeat(4096) })).rejects.toThrow(
      'message exceeds maximum envelope size',
    );
    await expect(sender.encode({ type: 'unknown' } as never)).rejects.toThrow(
      'invalid message payload',
    );

    const raw = await sender.encode({ type: 'msg', text: 'valid after a rejected message' });
    await expect(receiver.decode(raw)).resolves.toEqual({
      type: 'msg',
      text: 'valid after a rejected message',
    });
  });
});

describe('token bucket rate limiter', () => {
  it('limits local sends to ten tokens per ten seconds and refills over time', () => {
    let now = 0;
    const limiter = createRateLimiter(() => now);

    for (let count = 0; count < 10; count += 1) {
      expect(limiter.takeSendToken()).toBe(true);
    }
    expect(limiter.takeSendToken()).toBe(false);
    now = 1000;
    expect(limiter.takeSendToken()).toBe(true);
    now = 10_000;
    for (let count = 0; count < 9; count += 1) {
      expect(limiter.takeSendToken()).toBe(true);
    }
    expect(limiter.takeSendToken()).toBe(false);
  });

  it('allows thirty inbound tokens per peer in ten seconds', () => {
    let now = 0;
    const limiter = createRateLimiter(() => now);

    for (let count = 0; count < 30; count += 1) {
      expect(limiter.acceptFrom('peer-a')).toBe(true);
    }
    expect(limiter.acceptFrom('peer-a')).toBe(false);
    expect(limiter.acceptFrom('peer-b')).toBe(true);
    now = 10_000;
    expect(limiter.acceptFrom('peer-a')).toBe(true);
  });

  it('validates token bucket configuration and peer ids', () => {
    expect(() => new TokenBucket(0, 10_000)).toThrow(
      'token bucket capacity must be a positive integer',
    );
    expect(() => new TokenBucket(1, 0)).toThrow(
      'token bucket refill window must be a positive integer',
    );
    expect(() => createRateLimiter().acceptFrom('')).toThrow('peer id must not be empty');
  });
});
