/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
const hexDigits = '0123456789abcdef';

export function bytesToHex(bytes: Uint8Array<ArrayBuffer>): string {
  let value = '';

  for (const byte of bytes) {
    value += hexDigits.charAt((byte >> 4) & 15);
    value += hexDigits.charAt(byte & 15);
  }

  return value;
}

export function hexToBytes(value: string): Uint8Array<ArrayBuffer> {
  if (!/^(?:[0-9a-fA-F]{2})*$/.test(value)) {
    throw new Error('invalid hex');
  }

  const bytes = new Uint8Array(new ArrayBuffer(value.length / 2));
  for (let offset = 0; offset < value.length; offset += 2) {
    const byte = Number.parseInt(value.slice(offset, offset + 2), 16);
    bytes[offset / 2] = byte;
  }

  return bytes;
}
