/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
const ivLength = 12;
const tagLength = 128;
const maxCiphertextLength = 4096 + tagLength / 8;

export type Sealed = {
  iv: Uint8Array<ArrayBuffer>;
  ct: Uint8Array<ArrayBuffer>;
};

export async function seal(
  key: CryptoKey,
  aad: Uint8Array<ArrayBuffer>,
  plain: Uint8Array<ArrayBuffer>,
): Promise<Sealed> {
  if (plain.length > 4096) {
    throw new Error('plaintext exceeds maximum encrypted size');
  }

  const iv = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(ivLength)));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad, tagLength },
    key,
    plain,
  );

  return { iv, ct: new Uint8Array(ciphertext) };
}

export async function open(
  key: CryptoKey,
  aad: Uint8Array<ArrayBuffer>,
  sealed: Sealed,
): Promise<Uint8Array<ArrayBuffer>> {
  if (sealed.iv.length !== ivLength) {
    throw new Error('invalid encrypted message');
  }
  if (sealed.ct.length < tagLength / 8 || sealed.ct.length > maxCiphertextLength) {
    throw new Error('invalid encrypted message');
  }

  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: sealed.iv, additionalData: aad, tagLength },
      key,
      sealed.ct,
    );
    return new Uint8Array(plaintext);
  } catch {
    throw new Error('unable to decrypt message');
  }
}
