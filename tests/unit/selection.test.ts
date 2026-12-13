/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { describe, expect, it } from 'vitest';
import {
  codeIds,
  codeRequiresKey,
  decodeForCode,
  encodeForCode,
  inputForLegacyChannel,
  normalizeKey,
  outputForLegacyChannel,
  supportsOutput,
  supportsTapInput,
} from '../../src/codecs/selection.ts';

describe('code selection', () => {
  it('lists the seven codes in the fixed order', () => {
    expect(codeIds).toEqual(['morse', 'nato', 'bin', 'hex', 'caesar', 'atbash', 'vigenere']);
  });

  it('round trips each code with its fixed or keyed settings', () => {
    const cases = [
      { code: 'morse' as const, key: '', text: 'SOS TEST' },
      { code: 'nato' as const, key: '', text: 'SOS TEST' },
      { code: 'bin' as const, key: '', text: 'SOS TEST' },
      { code: 'hex' as const, key: '', text: 'SOS TEST' },
      { code: 'caesar' as const, key: '3', text: 'SOS TEST' },
      { code: 'atbash' as const, key: '', text: 'SOS TEST' },
      { code: 'vigenere' as const, key: 'LEMON', text: 'ATTACK AT DAWN' },
    ];

    for (const testCase of cases) {
      const encoded = encodeForCode(testCase.text, testCase.code, testCase.key);
      expect(encoded.length).toBeGreaterThan(0);
      expect(decodeForCode(encoded, testCase.code, testCase.key)).toBe(testCase.text);
    }
  });

  it('produces the expected cipher text for keyed codes', () => {
    expect(encodeForCode('ATTACK AT DAWN', 'caesar', '3')).toBe('DWWDFN DW GDZQ');
    expect(encodeForCode('ATTACK AT DAWN', 'atbash', '')).toBe('ZGGZXP ZG WZDM');
    expect(encodeForCode('ATTACKATDAWN', 'vigenere', 'lemon')).toBe('LXFOPVEFRNHR');
    expect(encodeForCode('SOS', 'bin', '')).toBe('01010011 01001111 01010011');
    expect(encodeForCode('SOS', 'hex', '')).toBe('53 4f 53');
  });

  it('only allows tap input for morse and binary', () => {
    expect(supportsTapInput('morse')).toBe(true);
    expect(supportsTapInput('bin')).toBe(true);
    for (const code of ['nato', 'hex', 'caesar', 'atbash', 'vigenere'] as const) {
      expect(supportsTapInput(code)).toBe(false);
    }
  });

  it('only allows light for morse and voice for morse or nato', () => {
    for (const code of codeIds) {
      expect(supportsOutput(code, 'text')).toBe(true);
      expect(supportsOutput(code, 'light')).toBe(code === 'morse');
      expect(supportsOutput(code, 'voice')).toBe(code === 'morse' || code === 'nato');
    }
  });

  it('only marks caesar and vigenere as keyed codes', () => {
    expect(codeRequiresKey('caesar')).toBe(true);
    expect(codeRequiresKey('vigenere')).toBe(true);
    expect(codeRequiresKey('morse')).toBe(false);
    expect(codeRequiresKey('nato')).toBe(false);
  });

  it('normalizes keys and rejects invalid key material', () => {
    expect(normalizeKey('caesar', '7')).toBe('7');
    expect(normalizeKey('vigenere', ' lemon ')).toBe('LEMON');
    expect(() => normalizeKey('caesar', '')).toThrow('KEY MISMATCH');
    expect(() => normalizeKey('caesar', '0')).toThrow('KEY MISMATCH');
    expect(() => normalizeKey('caesar', '26')).toThrow('KEY MISMATCH');
    expect(() => normalizeKey('vigenere', 'le mon')).toThrow('KEY MISMATCH');
    expect(() => normalizeKey('vigenere', 'ab')).toThrow('KEY MISMATCH');
    expect(() => normalizeKey('vigenere', '')).toThrow('KEY MISMATCH');
    expect(normalizeKey('morse', 'ignored')).toBe('');
  });

  it('maps legacy channel payloads onto the new modes', () => {
    expect(outputForLegacyChannel('morse')).toBe('text');
    expect(outputForLegacyChannel('tap')).toBe('text');
    expect(outputForLegacyChannel('light')).toBe('light');
    expect(outputForLegacyChannel('voice')).toBe('voice');
    expect(inputForLegacyChannel('tap')).toBe('tap');
    expect(inputForLegacyChannel('morse')).toBe('type');
  });
});
