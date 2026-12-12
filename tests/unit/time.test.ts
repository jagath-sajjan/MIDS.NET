/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { describe, expect, it } from 'vitest';
import { dtg, ircLine, mil } from '../../src/core/time.ts';

const sample = new Date('2026-11-28T14:22:37.000Z');

describe('military time formats', () => {
  it('formats UTC time as military time', () => {
    expect(mil(sample)).toBe('1422Z');
  });

  it('formats a standard date time group', () => {
    expect(dtg(sample)).toBe('281422Z NOV 26');
  });

  it('creates IRC style operator and system lines', () => {
    expect(ircLine('ALPHA-1', 'status green', sample)).toBe('[1422Z] <ALPHA-1> status green');
    expect(ircLine('SYSTEM', 'console ready', sample)).toBe('[1422Z] * SYSTEM console ready');
  });

  it('rejects invalid dates and multiline input', () => {
    expect(() => mil(new Date(Number.NaN))).toThrow('invalid date');
    expect(() => ircLine('ALPHA-1', 'first\nsecond', sample)).toThrow(
      'irc line text must be a single line',
    );
    expect(() => ircLine('bad\nnick', 'message', sample)).toThrow('invalid irc nick');
  });
});
