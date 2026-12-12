/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import type { Codec } from './types.ts';

function keyShifts(key: string | undefined): number[] {
  if (key === undefined || key.length === 0 || !/^[a-z]+$/i.test(key)) {
    throw new Error('vigenere key must contain only letters');
  }
  return Array.from(key.toUpperCase()).map((character) => character.charCodeAt(0) - 65);
}

function transform(text: string, key: string | undefined, direction: 1 | -1): string {
  const shifts = keyShifts(key);
  let keyOffset = 0;

  return Array.from(text)
    .map((character) => {
      const code = character.codePointAt(0) ?? 0;
      let base: number;
      if (code >= 65 && code <= 90) {
        base = 65;
      } else if (code >= 97 && code <= 122) {
        base = 97;
      } else {
        return character;
      }

      const shift = shifts[keyOffset % shifts.length] ?? 0;
      keyOffset += 1;
      const letter = code - base;
      return String.fromCharCode(base + ((letter + direction * shift + 26) % 26));
    })
    .join('');
}

function encode(text: string, opts?: { key?: string }): string {
  return transform(text, opts?.key, 1);
}

function decode(text: string, opts?: { key?: string }): string {
  return transform(text, opts?.key, -1);
}

export const vigenere: Codec = { id: 'vigenere', encode, decode };
