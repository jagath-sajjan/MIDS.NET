/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import type { Codec } from './types.ts';

const alphabet = [
  'ALFA',
  'BRAVO',
  'CHARLIE',
  'DELTA',
  'ECHO',
  'FOXTROT',
  'GOLF',
  'HOTEL',
  'INDIA',
  'JULIETT',
  'KILO',
  'LIMA',
  'MIKE',
  'NOVEMBER',
  'OSCAR',
  'PAPA',
  'QUEBEC',
  'ROMEO',
  'SIERRA',
  'TANGO',
  'UNIFORM',
  'VICTOR',
  'WHISKEY',
  'XRAY',
  'YANKEE',
  'ZULU',
] as const;

export const natoWords: ReadonlySet<string> = new Set([...alphabet, 'ALPHA', 'JULIET']);

const words = new Map<string, string>();
for (const [index, word] of alphabet.entries()) {
  words.set(word, String.fromCharCode(65 + index));
}
words.set('ALPHA', 'A');
words.set('JULIET', 'J');

function encode(text: string): string {
  return Array.from(text.toUpperCase())
    .map((character) => {
      if (character === ' ') {
        return '/';
      }

      const index = character.charCodeAt(0) - 65;
      const word = alphabet[index];
      if (word === undefined || character.length !== 1) {
        throw new Error(`unsupported nato character: ${character}`);
      }
      return word;
    })
    .join(' ');
}

function decode(text: string): string {
  if (text === '') {
    return '';
  }

  return text
    .split(' ')
    .map((word) => {
      if (word === '/') {
        return ' ';
      }

      const character = words.get(word.toUpperCase());
      if (character === undefined) {
        throw new Error(`unsupported nato spelling: ${word}`);
      }
      return character;
    })
    .join('');
}

export const nato: Codec = { id: 'nato', encode, decode };
