/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { hexToBytes } from '../core/crypto/hex.ts';
import type { Codec } from './types.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

function formatOf(opts?: { format?: 'binary' | 'hex' }): 'binary' | 'hex' {
  return opts?.format ?? 'binary';
}

function encode(text: string, opts?: { format?: 'binary' | 'hex' }): string {
  const bytes = encoder.encode(text);
  const format = formatOf(opts);

  if (format === 'hex') {
    return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join(' ');
  }

  return [...bytes].map((byte) => byte.toString(2).padStart(8, '0')).join(' ');
}

function decode(text: string, opts?: { format?: 'binary' | 'hex' }): string {
  const format = formatOf(opts);
  let bytes: Uint8Array<ArrayBuffer>;

  if (text === '') {
    bytes = new Uint8Array(0);
  } else if (format === 'hex') {
    if (!/^[\da-fA-F]{2}(?: [\da-fA-F]{2})*$/.test(text)) {
      throw new Error('invalid hex byte sequence');
    }
    bytes = hexToBytes(text.replaceAll(' ', ''));
  } else {
    if (!/^[01]{8}(?: [01]{8})*$/.test(text)) {
      throw new Error('invalid binary byte sequence');
    }
    bytes = new Uint8Array(text.split(' ').map((byte) => Number.parseInt(byte, 2)));
  }

  try {
    return decoder.decode(bytes);
  } catch {
    throw new Error('invalid utf 8 byte sequence');
  }
}

export const binhex: Codec = { id: 'binhex', encode, decode };
