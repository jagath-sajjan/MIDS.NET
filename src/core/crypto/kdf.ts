/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
const salt = new TextEncoder().encode('mids.v1');

export async function hkdfBits(
  secret: Uint8Array<ArrayBuffer>,
  info: string,
  bits: number,
): Promise<ArrayBuffer> {
  if (secret.length !== 32) {
    throw new Error('room secret must be 32 bytes');
  }
  if (!Number.isSafeInteger(bits) || bits < 8 || bits > 8160 || bits % 8 !== 0) {
    throw new Error('derived bit length must be a byte multiple from 8 to 8160');
  }

  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info: new TextEncoder().encode(info) },
    base,
    bits,
  );
}

export async function deriveTopic(
  secret: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await hkdfBits(secret, 'mids.topic', 256));
}

export async function deriveEncryptionKey(secret: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const material = await hkdfBits(secret, 'mids.enc', 256);
  return crypto.subtle.importKey('raw', material, { name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
}
