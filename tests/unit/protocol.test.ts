/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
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
  it('accepts supported payloads and legacy modes while rejecting unknown message types', () => {
    expect(
      protocolSchema.safeParse({ type: 'hello', protocol: 2, callsign: 'ALPHA-1' }).success,
    ).toBe(true);
    expect(protocolSchema.safeParse({ type: 'msg', text: 'hello' }).success).toBe(true);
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
      protocolSchema.safeParse({
        type: 'ctl',
        action: 'mode',
        code: 'vigenere',
        output: 'light',
        key: 'LEMON',
      }).success,
    ).toBe(true);
    expect(protocolSchema.safeParse({ type: 'ctl', action: 'radiocheck' }).success).toBe(true);
    expect(protocolSchema.safeParse({ type: 'bye' }).success).toBe(true);

    expect(protocolSchema.safeParse({ type: 'mode', channel: 'tap' }).success).toBe(true);
    expect(protocolSchema.safeParse({ type: 'mode', channel: 'telegraph' }).success).toBe(false);
    expect(protocolSchema.safeParse({ type: 'msg', text: 'hello', channel: 'light' }).success).toBe(
      true,
    );
    expect(protocolSchema.safeParse({ type: 'sys', event: 'connected' }).success).toBe(false);
    expect(protocolSchema.safeParse({ type: 'signal', sdp: 'v=0' }).success).toBe(false);
    expect(protocolSchema.safeParse({ type: 'attachment', filename: 'a.txt' }).success).toBe(false);
    expect(protocolSchema.safeParse({ type: 'bye', filename: 'a.txt' }).success).toBe(false);
    expect(protocolSchema.safeParse({ type: 'message', text: 'hello' }).success).toBe(false);
  });

  it('rejects unknown codes, outputs, and out of range fields', () => {
    expect(
      protocolSchema.safeParse({ type: 'ctl', action: 'mode', code: 'telegraph', output: 'text' })
        .success,
    ).toBe(false);
    expect(protocolSchema.safeParse({ type: 'msg', text: 'hello', code: 'base64' }).success).toBe(
      false,
    );
    expect(protocolSchema.safeParse({ type: 'msg', text: 'hello', output: 'video' }).success).toBe(
      false,
    );
    expect(protocolSchema.safeParse({ type: 'msg', text: 'x'.repeat(4097) }).success).toBe(false);
    expect(protocolSchema.safeParse({ type: 'hello', protocol: 0 }).success).toBe(false);
    expect(protocolSchema.safeParse({ type: 'ctl', action: 'shutdown' }).success).toBe(false);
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
    const raw = await sender.encode({ type: 'ctl', action: 'radiocheck' });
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

    await expect(receiver.decode(raw)).resolves.toEqual({ type: 'ctl', action: 'radiocheck' });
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
  it('allows a burst of five then sustains one send per second', () => {
    let now = 0;
    const limiter = createRateLimiter(() => now);

    for (let count = 0; count < 5; count += 1) {
      expect(limiter.takeSendToken('text')).toBe(true);
    }
    expect(limiter.takeSendToken('text')).toBe(false);
    now = 1000;
    expect(limiter.takeSendToken('text')).toBe(true);
    expect(limiter.takeSendToken('text')).toBe(false);
    now = 5000;
    for (let count = 0; count < 4; count += 1) {
      expect(limiter.takeSendToken('text')).toBe(true);
    }
    expect(limiter.takeSendToken('text')).toBe(false);
  });

  it('applies separate light and voice caps', () => {
    let now = 0;
    const limiter = createRateLimiter(() => now);

    for (let count = 0; count < 3; count += 1) {
      expect(limiter.takeSendToken('light')).toBe(true);
    }
    expect(limiter.takeSendToken('light')).toBe(false);
    expect(limiter.takeSendToken('voice')).toBe(true);
    now = 10_000;
    expect(limiter.takeSendToken('light')).toBe(true);
  });

  it('limits inbound traffic per peer independently', () => {
    let now = 0;
    const limiter = createRateLimiter(() => now);

    for (let count = 0; count < 5; count += 1) {
      expect(limiter.acceptFrom('peer-a', 'text')).toBe(true);
    }
    expect(limiter.acceptFrom('peer-a', 'text')).toBe(false);
    expect(limiter.acceptFrom('peer-b', 'text')).toBe(true);
    now = 5000;
    expect(limiter.acceptFrom('peer-a', 'text')).toBe(true);
  });

  it('validates token bucket configuration and peer ids', () => {
    expect(() => new TokenBucket(0, 10_000)).toThrow(
      'token bucket capacity must be a positive integer',
    );
    expect(() => new TokenBucket(1, 0)).toThrow(
      'token bucket refill window must be a positive integer',
    );
    expect(() => createRateLimiter().acceptFrom('', 'text')).toThrow('peer id must not be empty');
  });
});
