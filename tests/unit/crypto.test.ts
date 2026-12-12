/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { open, seal } from '../../src/core/crypto/aead.ts';
import { base64UrlToBytes, bytesToBase64Url } from '../../src/core/crypto/b64url.ts';
import { bytesToHex, hexToBytes } from '../../src/core/crypto/hex.ts';
import { deriveEncryptionKey, deriveTopic, hkdfBits } from '../../src/core/crypto/kdf.ts';
import { pad, unpad } from '../../src/core/crypto/padding.ts';
import { deriveSession } from '../../src/core/crypto/session.ts';

const encoder = new TextEncoder();
const secret = new Uint8Array(32).fill(7);
const aad = encoder.encode('mids:topic|1|alpha|1');

function bytes(value: string): Uint8Array<ArrayBuffer> {
  return encoder.encode(value);
}

describe('base64url', () => {
  it.each([
    ['', ''],
    ['f', 'Zg'],
    ['fo', 'Zm8'],
    ['foo', 'Zm9v'],
    ['foobar', 'Zm9vYmFy'],
  ])('matches vector %j', (plain, encoded) => {
    const source = bytes(plain);
    expect(bytesToBase64Url(source)).toBe(encoded);
    expect(new TextDecoder().decode(base64UrlToBytes(encoded))).toBe(plain);
  });

  it('uses the url safe alphabet without padding', () => {
    expect(bytesToBase64Url(new Uint8Array([251, 255]))).toBe('-_8');
  });

  it('round trips arbitrary byte arrays', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 2048 }), (source) => {
        const input = new Uint8Array(source);
        expect([...base64UrlToBytes(bytesToBase64Url(input))]).toEqual([...input]);
      }),
      { numRuns: 100 },
    );
  });

  it.each(['=', 'Zg=', 'A', 'AB', 'a+b', 'a/b', 'a b'])('rejects invalid input %j', (value) => {
    expect(() => base64UrlToBytes(value)).toThrow('invalid base64url');
  });
});

describe('hex', () => {
  it('encodes lowercase hex and decodes either case', () => {
    expect(bytesToHex(new Uint8Array([0, 15, 16, 255]))).toBe('000f10ff');
    expect([...hexToBytes('000F10fF')]).toEqual([0, 15, 16, 255]);
    expect(hexToBytes('')).toHaveLength(0);
  });

  it.each(['0', 'xyz', '00 11', '0x11'])('rejects invalid input %j', (value) => {
    expect(() => hexToBytes(value)).toThrow('invalid hex');
  });
});

describe('hkdf session derivation', () => {
  it('derives domain separated topic and non extractable aes key', async () => {
    const topic = await deriveTopic(secret);
    const session = await deriveSession(secret);

    expect(topic).toHaveLength(32);
    expect(session.topic).toBe(`mids:${bytesToHex(topic)}`);
    expect(session.key.extractable).toBe(false);
    expect(session.key.algorithm).toMatchObject({ name: 'AES-GCM', length: 256 });
    await expect(hkdfBits(secret, 'mids.topic', 256)).resolves.toBeInstanceOf(ArrayBuffer);
    await expect(deriveTopic(new Uint8Array(32).fill(8))).resolves.not.toEqual(topic);
  });

  it('rejects invalid secret and bit lengths', async () => {
    await expect(hkdfBits(new Uint8Array(31), 'mids.topic', 256)).rejects.toThrow(
      'room secret must be 32 bytes',
    );
    await expect(hkdfBits(secret, 'mids.topic', 0)).rejects.toThrow(
      'derived bit length must be a byte multiple from 8 to 8160',
    );
    await expect(hkdfBits(secret, 'mids.topic', 7)).rejects.toThrow(
      'derived bit length must be a byte multiple from 8 to 8160',
    );
    await expect(hkdfBits(secret, 'mids.topic', 1.5)).rejects.toThrow(
      'derived bit length must be a byte multiple from 8 to 8160',
    );
    await expect(hkdfBits(secret, 'mids.topic', 8168)).rejects.toThrow(
      'derived bit length must be a byte multiple from 8 to 8160',
    );
    await expect(hkdfBits(secret, 'mids.topic', 8)).resolves.toHaveProperty('byteLength', 1);
  });
});

describe('aes gcm', () => {
  it('seals and opens with authenticated additional data', async () => {
    const key = await deriveEncryptionKey(secret);
    const plain = bytes('private message');
    const sealed = await seal(key, aad, plain);

    expect(sealed.iv).toHaveLength(12);
    expect(sealed.ct.length).toBe(plain.length + 16);
    expect([...(await open(key, aad, sealed))]).toEqual([...plain]);
  });

  it('uses a fresh iv for each message', async () => {
    const key = await deriveEncryptionKey(secret);
    const first = await seal(key, aad, bytes('same'));
    const second = await seal(key, aad, bytes('same'));

    expect([...first.iv]).not.toEqual([...second.iv]);
    await expect(seal(key, aad, new Uint8Array(4097))).rejects.toThrow(
      'plaintext exceeds maximum encrypted size',
    );
  });

  it('rejects modified ciphertext, modified aad, and a wrong key', async () => {
    const key = await deriveEncryptionKey(secret);
    const wrongKey = await deriveEncryptionKey(new Uint8Array(32).fill(9));
    const sealed = await seal(key, aad, bytes('private message'));
    const tampered = { iv: sealed.iv, ct: sealed.ct.slice() };
    tampered.ct[0] = (tampered.ct[0] ?? 0) ^ 1;

    await expect(open(key, aad, tampered)).rejects.toThrow('unable to decrypt message');
    await expect(open(key, bytes('different aad'), sealed)).rejects.toThrow(
      'unable to decrypt message',
    );
    await expect(open(wrongKey, aad, sealed)).rejects.toThrow('unable to decrypt message');
  });

  it('rejects invalid iv and ciphertext sizes', async () => {
    const key = await deriveEncryptionKey(secret);
    const empty = new Uint8Array(0);
    const goodIv = new Uint8Array(12);

    await expect(open(key, aad, { iv: empty, ct: new Uint8Array(16) })).rejects.toThrow(
      'invalid encrypted message',
    );
    await expect(open(key, aad, { iv: goodIv, ct: new Uint8Array(15) })).rejects.toThrow(
      'invalid encrypted message',
    );
    await expect(open(key, aad, { iv: goodIv, ct: new Uint8Array(4113) })).rejects.toThrow(
      'invalid encrypted message',
    );
  });
});

describe('plaintext padding', () => {
  it.each([
    [0, 256],
    [254, 256],
    [255, 512],
    [510, 512],
    [511, 1024],
    [1022, 1024],
    [1023, 2048],
    [2046, 2048],
    [2047, 4096],
    [4094, 4096],
  ])('pads %i bytes to the %i byte bucket and unpads exactly', (length, bucket) => {
    const plain = new Uint8Array(length).fill(42);
    const padded = pad(plain);

    expect(padded).toHaveLength(bucket);
    expect([...unpad(padded)]).toEqual([...plain]);
  });

  it('rejects oversize plaintext and malformed padded values', () => {
    expect(() => pad(new Uint8Array(4095))).toThrow('plaintext exceeds maximum padded size');
    expect(() => unpad(new Uint8Array(255))).toThrow('invalid padded message size');

    const invalidLength = new Uint8Array(256);
    invalidLength[0] = 1;
    invalidLength[1] = 255;
    expect(() => unpad(invalidLength)).toThrow('invalid padded message length');
  });
});
