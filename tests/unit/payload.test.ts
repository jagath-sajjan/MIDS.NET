/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { describe, expect, it } from 'vitest';
import { isValidPayload, maximumPayloadLength, validatePayload } from '../../src/codecs/payload.ts';
import { codeIds, type CodeId } from '../../src/codecs/selection.ts';
import { protocolSchema } from '../../src/protocol/schema.ts';

const validPayloads: Record<CodeId, string> = {
  morse: '.... . .-.. .-.. ---',
  nato: 'HOTEL ECHO LIMA LIMA OSCAR',
  bin: '01001000 01000101',
  hex: '48 45',
  caesar: 'KHOOR',
  atbash: 'SVOOL',
  vigenere: 'LXFOPVEFRNHR',
};

describe('payload validation', () => {
  it('accepts a valid payload for every code', () => {
    for (const code of codeIds) {
      expect(isValidPayload(code, validPayloads[code])).toBe(true);
      expect(validatePayload(code, validPayloads[code])).toBe(validPayloads[code]);
      expect(
        protocolSchema.safeParse({ type: 'msg', code, payload: validPayloads[code] }).success,
      ).toBe(true);
    }
  });

  it('rejects payloads outside the character set of each code', () => {
    const invalid: Record<CodeId, string> = {
      morse: '.... ABC',
      nato: 'HELLO WORLD',
      bin: '01001000 01000010 2',
      hex: '48 4g',
      caesar: 'k h o o r',
      atbash: 's v o o l',
      vigenere: 'lxfopv',
    };

    for (const code of codeIds) {
      expect(isValidPayload(code, invalid[code])).toBe(false);
      expect(() => validatePayload(code, invalid[code])).toThrow('invalid payload');
      expect(protocolSchema.safeParse({ type: 'msg', code, payload: invalid[code] }).success).toBe(
        false,
      );
    }
  });

  it('accepts uppercase hex payloads', () => {
    expect(isValidPayload('hex', '53 4F 53')).toBe(true);
    expect(
      protocolSchema.safeParse({ type: 'msg', code: 'hex', payload: '53 4F 53' }).success,
    ).toBe(true);
  });

  it('enforces the 280 character payload cap', () => {
    expect(isValidPayload('caesar', 'A'.repeat(maximumPayloadLength))).toBe(true);
    expect(isValidPayload('caesar', 'A'.repeat(maximumPayloadLength + 1))).toBe(false);
    expect(isValidPayload('morse', '')).toBe(false);
    expect(isValidPayload('morse', '/')).toBe(false);
  });
});
