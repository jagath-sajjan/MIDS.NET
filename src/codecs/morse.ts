/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import type { Codec } from './types.ts';

const codes: Record<string, string> = {
  A: '.-',
  B: '-...',
  C: '-.-.',
  D: '-..',
  E: '.',
  F: '..-.',
  G: '--.',
  H: '....',
  I: '..',
  J: '.---',
  K: '-.-',
  L: '.-..',
  M: '--',
  N: '-.',
  O: '---',
  P: '.--.',
  Q: '--.-',
  R: '.-.',
  S: '...',
  T: '-',
  U: '..-',
  V: '...-',
  W: '.--',
  X: '-..-',
  Y: '-.--',
  Z: '--..',
  '0': '-----',
  '1': '.----',
  '2': '..---',
  '3': '...--',
  '4': '....-',
  '5': '.....',
  '6': '-....',
  '7': '--...',
  '8': '---..',
  '9': '----.',
  '.': '.-.-.-',
  ',': '--..--',
  '?': '..--..',
  "'": '.----.',
  '!': '-.-.--',
  '/': '-..-.',
  '(': '-.--.',
  ')': '-.--.-',
  '&': '.-...',
  ':': '---...',
  ';': '-.-.-.',
  '=': '-...-',
  '+': '.-.-.',
  '-': '-....-',
  _: '..--.-',
  '"': '.-..-.',
  $: '...-..-',
  '@': '.--.-.',
  ' ': '/',
};

const characters = new Map(Object.entries(codes).map(([character, code]) => [code, character]));

function encode(text: string): string {
  return Array.from(text)
    .map((character) => {
      const code = codes[character.toUpperCase()];
      if (code === undefined) {
        throw new Error(`unsupported morse character: ${character}`);
      }
      return code;
    })
    .join(' ');
}

function decode(text: string): string {
  if (text === '') {
    return '';
  }

  return text
    .split(' ')
    .map((code) => {
      if (code === '/') {
        return ' ';
      }
      const character = characters.get(code);
      if (character === undefined) {
        throw new Error(`unsupported morse code: ${code}`);
      }
      return character;
    })
    .join('');
}

export const morse: Codec = { id: 'morse', encode, decode };
