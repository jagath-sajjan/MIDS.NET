/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
const lengthBytes = 2;
const buckets = [256, 512, 1024, 2048, 4096] as const;

export function pad(plain: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  const requiredLength = plain.length + lengthBytes;
  const bucketSize = buckets.find((size) => size >= requiredLength);

  if (bucketSize === undefined) {
    throw new Error('plaintext exceeds maximum padded size');
  }

  const padded = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(bucketSize)));
  padded[0] = (plain.length >> 8) & 255;
  padded[1] = plain.length & 255;
  padded.set(plain, lengthBytes);

  return padded;
}

export function unpad(padded: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  if (!buckets.some((size) => size === padded.length)) {
    throw new Error('invalid padded message size');
  }

  const plainLength = new DataView(padded.buffer, padded.byteOffset, padded.byteLength).getUint16(
    0,
  );
  if (plainLength > padded.length - lengthBytes) {
    throw new Error('invalid padded message length');
  }

  return padded.slice(lengthBytes, lengthBytes + plainLength);
}
