/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { atbash, binhex, caesar, codecs, morse, nato, vigenere } from '../../src/codecs/index.ts';

const alphabetText = fc
  .array(
    fc.constantFrom(
      ...Array.from(
        'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz 0123456789.,?!\'()/&:;=+-_"$@',
      ),
    ),
  )
  .map((characters) => characters.join(''));
const messageText = fc
  .array(
    fc.constantFrom(
      ...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz 0123456789.,!? -'),
    ),
  )
  .map((characters) => characters.join(''));

describe('codec index', () => {
  it('exports all six codecs with unique ids', () => {
    expect(codecs.map(({ id }) => id)).toEqual([
      'morse',
      'nato',
      'binhex',
      'caesar',
      'atbash',
      'vigenere',
    ]);
    expect(new Set(codecs.map(({ id }) => id)).size).toBe(codecs.length);
  });
});

describe('morse', () => {
  it('round trips supported characters in canonical uppercase form', () => {
    fc.assert(
      fc.property(alphabetText, (text) => {
        expect(morse.decode(morse.encode(text))).toBe(text.toUpperCase());
      }),
    );
  });

  it('encodes common punctuation and separates words', () => {
    expect(morse.encode('SOS?')).toBe('... --- ... ..--..');
    expect(morse.decode('.-.-.- --..--')).toBe('.,');
    expect(morse.decode(morse.encode('HELLO WORLD'))).toBe('HELLO WORLD');
    expect(morse.decode('')).toBe('');
  });

  it('rejects unknown characters and malformed codes', () => {
    expect(() => morse.encode('café')).toThrow('unsupported morse character');
    expect(() => morse.decode('...  ---')).toThrow('unsupported morse code');
    expect(() => morse.decode('..x')).toThrow('unsupported morse code');
  });
});

describe('nato', () => {
  it('round trips supported letters and spaces in canonical uppercase form', () => {
    fc.assert(
      fc.property(messageText, (text) => {
        const lettersAndSpaces = Array.from(text)
          .filter((character) => /[a-z ]/i.test(character))
          .join('');
        expect(nato.decode(nato.encode(lettersAndSpaces))).toBe(lettersAndSpaces.toUpperCase());
      }),
    );
  });

  it('uses ICAO spellings and accepts the common alternate spellings', () => {
    expect(nato.encode('AJ')).toBe('ALFA JULIETT');
    expect(nato.decode('ALPHA JULIET')).toBe('AJ');
    expect(nato.decode('alfa juliett')).toBe('AJ');
    expect(nato.decode('')).toBe('');
  });

  it('rejects unsupported characters and spellings', () => {
    expect(() => nato.encode('A1')).toThrow('unsupported nato character');
    expect(() => nato.decode('APPLE')).toThrow('unsupported nato spelling');
    expect(() => nato.decode('ALFA  BRAVO')).toThrow('unsupported nato spelling');
  });
});

describe('binary and hex', () => {
  it('round trips UTF 8 text in binary and hex formats', () => {
    fc.assert(
      fc.property(messageText, (text) => {
        expect(binhex.decode(binhex.encode(text))).toBe(text);
        expect(binhex.decode(binhex.encode(text, { format: 'hex' }), { format: 'hex' })).toBe(text);
      }),
    );
    expect(binhex.decode(binhex.encode('MIDS ✓', { format: 'hex' }), { format: 'hex' })).toBe(
      'MIDS ✓',
    );
  });

  it('rejects malformed byte sequences and invalid utf 8', () => {
    expect(() => binhex.decode('010')).toThrow('invalid binary byte sequence');
    expect(() => binhex.decode('GG', { format: 'hex' })).toThrow('invalid hex byte sequence');
    expect(() => binhex.decode('11111111')).toThrow('invalid utf 8 byte sequence');
    expect(binhex.decode('')).toBe('');
  });
});

describe('caesar', () => {
  it('round trips text with the default and custom shifts', () => {
    fc.assert(
      fc.property(messageText, fc.integer({ min: -1000, max: 1000 }), (text, shift) => {
        expect(caesar.decode(caesar.encode(text, { shift }), { shift })).toBe(text);
      }),
    );
    expect(caesar.encode('Abc xyz!')).toBe('Def abc!');
  });

  it('rejects non integer shifts', () => {
    expect(() => caesar.encode('abc', { shift: 1.5 })).toThrow(
      'caesar shift must be a safe integer',
    );
  });
});

describe('atbash', () => {
  it('round trips text and preserves case and punctuation', () => {
    fc.assert(
      fc.property(messageText, (text) => {
        expect(atbash.decode(atbash.encode(text))).toBe(text);
      }),
    );
    expect(atbash.encode('Abc xyz!')).toBe('Zyx cba!');
  });
});

describe('vigenere', () => {
  it('round trips with ASCII letter keys', () => {
    fc.assert(
      fc.property(alphabetText, fc.stringMatching(/^[A-Za-z]{1,16}$/), (text, key) => {
        expect(vigenere.decode(vigenere.encode(text, { key }), { key })).toBe(text);
      }),
    );
    expect(vigenere.encode('Attack at dawn!', { key: 'LEMON' })).toBe('Lxfopv ef rnhr!');
  });

  it('requires a non empty alphabetic key', () => {
    expect(() => vigenere.encode('abc')).toThrow('vigenere key must contain only letters');
    expect(() => vigenere.decode('abc', { key: '' })).toThrow(
      'vigenere key must contain only letters',
    );
    expect(() => vigenere.encode('abc', { key: 'key1' })).toThrow(
      'vigenere key must contain only letters',
    );
  });
});
