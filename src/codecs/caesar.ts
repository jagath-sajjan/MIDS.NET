/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import type { Codec } from './types.ts';

function normalizedShift(opts?: { shift?: number }): number {
  const shift = opts?.shift ?? 3;
  if (!Number.isSafeInteger(shift)) {
    throw new Error('caesar shift must be a safe integer');
  }
  return ((shift % 26) + 26) % 26;
}

function transform(text: string, shift: number): string {
  return Array.from(text)
    .map((character) => {
      const code = character.codePointAt(0) ?? 0;
      if (code >= 65 && code <= 90) {
        return String.fromCharCode(65 + ((code - 65 + shift) % 26));
      }
      if (code >= 97 && code <= 122) {
        return String.fromCharCode(97 + ((code - 97 + shift) % 26));
      }
      return character;
    })
    .join('');
}

function encode(text: string, opts?: { shift?: number }): string {
  return transform(text, normalizedShift(opts));
}

function decode(text: string, opts?: { shift?: number }): string {
  return transform(text, 26 - normalizedShift(opts));
}

export const caesar: Codec = { id: 'caesar', encode, decode };
