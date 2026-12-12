/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function bytesToBase64Url(bytes: Uint8Array<ArrayBuffer>): string {
  let encoded = '';

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  for (let offset = 0; offset < bytes.length; offset += 3) {
    const first = view.getUint8(offset);
    const secondExists = offset + 1 < bytes.length;
    const thirdExists = offset + 2 < bytes.length;
    const second = secondExists ? view.getUint8(offset + 1) : 0;
    const third = thirdExists ? view.getUint8(offset + 2) : 0;
    const block = (first << 16) | (second << 8) | third;

    encoded += alphabet.charAt((block >> 18) & 63);
    encoded += alphabet.charAt((block >> 12) & 63);
    if (secondExists) {
      encoded += alphabet.charAt((block >> 6) & 63);
    }
    if (thirdExists) {
      encoded += alphabet.charAt(block & 63);
    }
  }

  return encoded;
}

export function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]*$/.test(value) || value.length % 4 === 1) {
    throw new Error('invalid base64url');
  }

  const bytes = new Uint8Array(new ArrayBuffer(Math.floor((value.length * 3) / 4)));
  let outputOffset = 0;

  for (let offset = 0; offset < value.length; offset += 4) {
    const chars = value.slice(offset, offset + 4);
    const first = alphabet.indexOf(chars.charAt(0));
    const second = alphabet.indexOf(chars.charAt(1));
    const thirdExists = chars.length > 2;
    const fourthExists = chars.length > 3;
    const third = thirdExists ? alphabet.indexOf(chars.charAt(2)) : 0;
    const fourth = fourthExists ? alphabet.indexOf(chars.charAt(3)) : 0;

    const block = (first << 18) | (second << 12) | (third << 6) | fourth;
    bytes[outputOffset] = (block >> 16) & 255;
    outputOffset += 1;
    if (thirdExists) {
      bytes[outputOffset] = (block >> 8) & 255;
      outputOffset += 1;
    }
    if (fourthExists) {
      bytes[outputOffset] = block & 255;
      outputOffset += 1;
    }
  }

  if (bytesToBase64Url(bytes) !== value) {
    throw new Error('invalid base64url');
  }

  return bytes;
}
