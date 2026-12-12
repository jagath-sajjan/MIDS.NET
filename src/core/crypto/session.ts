/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { bytesToHex } from './hex.ts';
import { deriveEncryptionKey, deriveTopic } from './kdf.ts';

export type CryptoSession = {
  topic: string;
  key: CryptoKey;
};

export async function deriveSession(secret: Uint8Array<ArrayBuffer>): Promise<CryptoSession> {
  const [topicBytes, key] = await Promise.all([deriveTopic(secret), deriveEncryptionKey(secret)]);

  return {
    topic: `mids:${bytesToHex(topicBytes)}`,
    key,
  };
}
