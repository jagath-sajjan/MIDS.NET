/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { atbash } from './atbash.ts';
import { binhex } from './binhex.ts';
import { caesar } from './caesar.ts';
import { morse } from './morse.ts';
import { nato } from './nato.ts';
import { vigenere } from './vigenere.ts';

export const codeIds = ['morse', 'nato', 'bin', 'hex', 'caesar', 'atbash', 'vigenere'] as const;
export type CodeId = (typeof codeIds)[number];

export const outputIds = ['text', 'light', 'voice'] as const;
export type OutputId = (typeof outputIds)[number];

export const legacyChannelIds = ['morse', 'tap', 'light', 'voice'] as const;
export type LegacyChannel = (typeof legacyChannelIds)[number];

export type InputMode = 'type' | 'tap';

export function codeRequiresKey(code: CodeId): boolean {
  return code === 'caesar' || code === 'vigenere';
}

export function supportsTapInput(code: CodeId): boolean {
  return code === 'morse' || code === 'bin';
}

export function supportsOutput(code: CodeId, output: OutputId): boolean {
  if (output === 'text') {
    return true;
  }
  if (output === 'light') {
    return code === 'morse';
  }
  return code === 'morse' || code === 'nato';
}

export function normalizeKey(code: CodeId, key: string): string {
  if (code === 'caesar') {
    const trimmed = key.trim();
    if (!/^\d{1,2}$/.test(trimmed)) {
      throw new Error('KEY MISMATCH');
    }
    const shift = Number(trimmed);
    if (shift < 1 || shift > 25) {
      throw new Error('KEY MISMATCH');
    }
    return String(shift);
  }

  if (code === 'vigenere') {
    const trimmed = key.trim().toUpperCase();
    if (!/^[A-Z]{3,32}$/.test(trimmed)) {
      throw new Error('KEY MISMATCH');
    }
    return trimmed;
  }

  return '';
}

export function encodeForCode(text: string, code: CodeId, key: string): string {
  if (code === 'morse') {
    return morse.encode(text);
  }
  if (code === 'nato') {
    return nato.encode(text);
  }
  if (code === 'bin') {
    return binhex.encode(text, { format: 'binary' });
  }
  if (code === 'hex') {
    return binhex.encode(text, { format: 'hex' });
  }
  if (code === 'caesar') {
    return caesar.encode(text, { shift: Number(normalizeKey(code, key)) });
  }
  if (code === 'atbash') {
    return atbash.encode(text);
  }
  return vigenere.encode(text, { key: normalizeKey(code, key) });
}

export function decodeForCode(text: string, code: CodeId, key: string): string {
  if (code === 'morse') {
    return morse.decode(text);
  }
  if (code === 'nato') {
    return nato.decode(text);
  }
  if (code === 'bin') {
    return binhex.decode(text, { format: 'binary' });
  }
  if (code === 'hex') {
    return binhex.decode(text, { format: 'hex' });
  }
  if (code === 'caesar') {
    return caesar.decode(text, { shift: Number(normalizeKey(code, key)) });
  }
  if (code === 'atbash') {
    return atbash.decode(text);
  }
  return vigenere.decode(text, { key: normalizeKey(code, key) });
}

export function outputForLegacyChannel(channel: LegacyChannel): OutputId {
  if (channel === 'light') {
    return 'light';
  }
  if (channel === 'voice') {
    return 'voice';
  }
  return 'text';
}

export function inputForLegacyChannel(channel: LegacyChannel): InputMode {
  return channel === 'tap' ? 'tap' : 'type';
}

export function labelForCode(code: CodeId): string {
  return code.toUpperCase();
}

export function labelForOutput(output: OutputId): string {
  return output.toUpperCase();
}
