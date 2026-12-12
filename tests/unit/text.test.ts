/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { describe, expect, it } from 'vitest';
import { createRateLimiter } from '../../src/protocol/ratelimit.ts';
import {
  maximumMessageLength,
  isValidMessageText,
  sanitizeMessageText,
} from '../../src/protocol/text.ts';

describe('message validation', () => {
  it('trims and strips control characters', () => {
    expect(sanitizeMessageText('  hello\t\nthere  ')).toBe('hellothere');
    expect(sanitizeMessageText('a\u0000b\u007fc')).toBe('abc');
  });

  it('accepts printable ascii within the length limit', () => {
    expect(sanitizeMessageText('ROGER THAT / 5 BY 5')).toBe('ROGER THAT / 5 BY 5');
    expect(sanitizeMessageText('x'.repeat(maximumMessageLength))).toHaveLength(
      maximumMessageLength,
    );
    expect(isValidMessageText('observed station, standby')).toBe(true);
  });

  it('rejects empty, oversized, and non printable text', () => {
    expect(() => sanitizeMessageText(' \n\t ')).toThrow('LINK INVALID');
    expect(() => sanitizeMessageText('x'.repeat(maximumMessageLength + 1))).toThrow('LINK INVALID');
    expect(() => sanitizeMessageText('caf\u00e9')).toThrow('LINK INVALID');
    expect(() => sanitizeMessageText('<b>hello</b>')).toThrow('LINK INVALID');
  });

  it('rejects links, schemes, and attachment like payloads', () => {
    for (const payload of [
      'see https://example.com',
      'visit www.example.com',
      'data:text/plain,hello',
      'javascript:alert(1)',
      'http://host',
    ]) {
      expect(() => sanitizeMessageText(payload)).toThrow('LINK INVALID');
      expect(isValidMessageText(payload)).toBe(false);
    }
  });

  it('does not reject ordinary punctuation or radio vocabulary', () => {
    expect(isValidMessageText('ROGER. WILCO? SAY AGAIN!')).toBe(true);
    expect(isValidMessageText('5 BY 5 / 120 MS')).toBe(true);
  });
});

describe('rate limiter defaults', () => {
  it('exposes a fresh limiter with burst and sustained behavior', () => {
    let now = 0;
    const limiter = createRateLimiter(() => now);
    for (let count = 0; count < 5; count += 1) {
      expect(limiter.takeSendToken('text')).toBe(true);
    }
    expect(limiter.takeSendToken('text')).toBe(false);
    now = 1000;
    expect(limiter.takeSendToken('text')).toBe(true);
  });
});
