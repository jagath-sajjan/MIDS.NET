/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { describe, expect, it } from 'vitest';
import { encodeForCode, type CodeId } from '../../src/codecs/selection.ts';
import { deriveEncryptionKey } from '../../src/core/crypto/kdf.ts';
import { createEnvelopeChannel } from '../../src/protocol/envelope.ts';
import { protocolSchema, type ProtocolPayload } from '../../src/protocol/schema.ts';

const secret = new Uint8Array(32).fill(29);
const topic = 'mids:wire-test';

type WireCase = {
  code: CodeId;
  key: string;
  plaintext: string;
};

const cases: WireCase[] = [
  { code: 'morse', key: '', plaintext: 'MEET AT DAWN' },
  { code: 'nato', key: '', plaintext: 'MEET AT DAWN' },
  { code: 'bin', key: '', plaintext: 'MEET AT DAWN' },
  { code: 'hex', key: '', plaintext: 'MEET AT DAWN' },
  { code: 'caesar', key: '19', plaintext: 'MEET AT DAWN' },
  { code: 'atbash', key: '', plaintext: 'MEET AT DAWN' },
  { code: 'vigenere', key: 'ZEBRAUNICORN', plaintext: 'MEET AT DAWN' },
];

async function channels() {
  const key = await deriveEncryptionKey(secret);
  return {
    sender: createEnvelopeChannel(topic, key),
    receiver: createEnvelopeChannel(topic, key),
  };
}

describe('payload only envelopes', () => {
  it('sends coded payloads for every code without key material', async () => {
    const { sender, receiver } = await channels();

    for (const testCase of cases) {
      const payload = encodeForCode(testCase.plaintext, testCase.code, testCase.key);
      const message: ProtocolPayload = {
        type: 'msg',
        code: testCase.code,
        payload,
        output: 'text',
      };
      const raw = await sender.encode(message);
      const wire = JSON.parse(raw) as Record<string, unknown>;

      expect(Object.keys(wire).sort()).toEqual(['ct', 'iv', 'seq', 'v']);
      expect(raw).not.toContain(testCase.plaintext);

      const decoded = await receiver.decode(raw);
      expect(decoded).toEqual(message);
      expect(Object.keys(decoded).sort()).toEqual(['code', 'output', 'payload', 'type']);
      expect(JSON.stringify(decoded)).not.toContain('"key":');
      expect(JSON.stringify(decoded)).not.toContain('"shift":');
      expect(JSON.stringify(decoded)).not.toContain('"plain":');
      expect(JSON.stringify(decoded)).not.toContain('"text":');
      expect(JSON.stringify(decoded)).not.toContain('"decoded":');
    }
  });

  it('keeps mode control traffic free of keys and shifts', async () => {
    const { sender, receiver } = await channels();
    const control: ProtocolPayload = {
      type: 'ctl',
      action: 'mode',
      code: 'vigenere',
      output: 'text',
    };
    const raw = await sender.encode(control);

    await expect(receiver.decode(raw)).resolves.toEqual(control);
    expect(raw).not.toContain('ZEBRAUNICORN');
    expect(raw).not.toContain('"key"');
    expect(raw).not.toContain('"shift"');
  });

  it('rejects plaintext, key, and shift fields on every wire payload', async () => {
    const { sender, receiver } = await channels();
    const message = {
      type: 'msg' as const,
      code: 'caesar' as const,
      payload: encodeForCode('MEET AT DAWN', 'caesar', '19'),
      output: 'text' as const,
    };
    const control = {
      type: 'ctl' as const,
      action: 'mode' as const,
      code: 'caesar' as const,
      output: 'text' as const,
    };

    for (const field of ['text', 'plain', 'key', 'shift', 'decoded'] as const) {
      expect(protocolSchema.safeParse({ ...message, [field]: 'LEAK' }).success).toBe(false);
      expect(protocolSchema.safeParse({ ...control, [field]: 'LEAK' }).success).toBe(false);
      await expect(sender.encode({ ...message, [field]: 'LEAK' })).rejects.toThrow(
        'invalid message payload',
      );
    }

    const raw = await sender.encode(message);
    const wire = JSON.parse(raw) as Record<string, unknown>;
    await expect(receiver.decode(JSON.stringify({ ...wire, key: 'LEAK' }))).rejects.toThrow(
      'invalid envelope',
    );
    await expect(receiver.decode(raw)).resolves.toEqual(message);
  });

  it('requires an explicit valid key before keyed codes encode', () => {
    expect(() => encodeForCode('MEET AT DAWN', 'caesar', '')).toThrow('KEY MISMATCH');
    expect(() => encodeForCode('MEET AT DAWN', 'caesar', '26')).toThrow('KEY MISMATCH');
    expect(() => encodeForCode('MEET AT DAWN', 'vigenere', '')).toThrow('KEY MISMATCH');
    expect(() => encodeForCode('MEET AT DAWN', 'vigenere', 'AB')).toThrow('KEY MISMATCH');
  });
});
