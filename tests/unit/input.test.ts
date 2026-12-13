/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { describe, expect, it } from 'vitest';
import { preparePayload, supportsAsIsToggle, supportsRawPayload } from '../../src/codecs/input.ts';

describe('composer input preparation', () => {
  it('sends coded payloads as is for the auto detected codes', () => {
    const cases = [
      { code: 'morse' as const, text: '... --- ...', payload: '... --- ...' },
      { code: 'nato' as const, text: 'sierra oscar sierra', payload: 'SIERRA OSCAR SIERRA' },
      {
        code: 'bin' as const,
        text: '01010011 01001111 01010011',
        payload: '01010011 01001111 01010011',
      },
      { code: 'hex' as const, text: '53 4F 53', payload: '53 4F 53' },
      { code: 'hex' as const, text: '53 4f 53', payload: '53 4f 53' },
    ];

    for (const testCase of cases) {
      expect(preparePayload(testCase.text, testCase.code, '')).toEqual({
        payload: testCase.payload,
        asIs: true,
      });
    }
  });

  it('encodes plaintext that is not already a valid payload', () => {
    expect(preparePayload('SOS', 'morse', '')).toEqual({
      payload: '... --- ...',
      asIs: false,
    });
    expect(preparePayload('SOS', 'nato', '')).toEqual({
      payload: 'SIERRA OSCAR SIERRA',
      asIs: false,
    });
    expect(preparePayload('SOS', 'bin', '')).toEqual({
      payload: '01010011 01001111 01010011',
      asIs: false,
    });
    expect(preparePayload('SOS', 'hex', '')).toEqual({
      payload: '53 4f 53',
      asIs: false,
    });
    expect(preparePayload('sos', 'hex', '')).toEqual({
      payload: '53 4f 53',
      asIs: false,
    });
  });

  it('keeps letter codes encoding until as is is requested', () => {
    expect(preparePayload('HELLO', 'atbash', '')).toEqual({
      payload: 'SVOOL',
      asIs: false,
    });
    expect(preparePayload('SVOOL', 'atbash', '', true)).toEqual({
      payload: 'SVOOL',
      asIs: true,
    });
    expect(preparePayload('FGH', 'caesar', '5')).toEqual({
      payload: 'KLM',
      asIs: false,
    });
    expect(preparePayload('FGH', 'caesar', '', true)).toEqual({
      payload: 'FGH',
      asIs: true,
    });
    expect(preparePayload('LXFOPVEFRNHR', 'vigenere', '', true)).toEqual({
      payload: 'LXFOPVEFRNHR',
      asIs: true,
    });
  });

  it('rejects as is input that is not a valid payload', () => {
    expect(() => preparePayload('HELLO WORLD', 'morse', '', true)).toThrow('invalid payload');
  });

  it('marks the expected code groups', () => {
    for (const code of ['morse', 'nato', 'bin', 'hex'] as const) {
      expect(supportsRawPayload(code)).toBe(true);
      expect(supportsAsIsToggle(code)).toBe(false);
    }
    for (const code of ['atbash', 'caesar', 'vigenere'] as const) {
      expect(supportsRawPayload(code)).toBe(false);
      expect(supportsAsIsToggle(code)).toBe(true);
    }
  });
});
