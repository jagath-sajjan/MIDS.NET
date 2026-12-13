/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { open, seal, type Sealed } from '../core/crypto/aead.ts';
import { base64UrlToBytes, bytesToBase64Url } from '../core/crypto/b64url.ts';
import { pad, unpad } from '../core/crypto/padding.ts';
import { protocolSchema, type ProtocolPayload } from './schema.ts';

const version = 2;
const maxEnvelopeCharacters = 6000;
const maxPayloadBytes = 4094;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

type WireEnvelope = {
  v: number;
  seq: number;
  iv: string;
  ct: string;
};

function aadFor(topic: string, envelopeVersion: number, sequence: number): Uint8Array<ArrayBuffer> {
  return encoder.encode(`${topic}|${String(envelopeVersion)}|${String(sequence)}`);
}

function parseEnvelope(raw: string): WireEnvelope {
  if (raw.length > maxEnvelopeCharacters) {
    throw new Error('envelope exceeds maximum size');
  }

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error('invalid envelope');
  }

  if (
    typeof value !== 'object' ||
    value === null ||
    !('v' in value) ||
    !('seq' in value) ||
    !('iv' in value) ||
    !('ct' in value) ||
    typeof value.v !== 'number' ||
    !Number.isSafeInteger(value.v) ||
    typeof value.seq !== 'number' ||
    !Number.isSafeInteger(value.seq) ||
    value.seq < 1 ||
    typeof value.iv !== 'string' ||
    value.iv.length !== 16 ||
    typeof value.ct !== 'string' ||
    value.ct.length === 0 ||
    value.ct.length > 5483 ||
    Object.keys(value).length !== 4
  ) {
    throw new Error('invalid envelope');
  }

  return value as WireEnvelope;
}

function parsePayload(raw: Uint8Array<ArrayBuffer>): ProtocolPayload {
  let value: unknown;
  try {
    value = JSON.parse(decoder.decode(unpad(raw)));
  } catch {
    throw new Error('invalid message payload');
  }

  const result = protocolSchema.safeParse(value);
  if (!result.success) {
    throw new Error('invalid message payload');
  }
  return result.data;
}

export type EnvelopeChannel = {
  encode(payload: ProtocolPayload): Promise<string>;
  decode(raw: string): Promise<ProtocolPayload>;
};

export function createEnvelopeChannel(topic: string, key: CryptoKey): EnvelopeChannel {
  if (topic.length === 0 || topic.length > 128) {
    throw new Error('invalid envelope topic');
  }

  let sentSequence = 0;
  let receivedSequence = 0;
  let encodeQueue: Promise<unknown> = Promise.resolve();
  let decodeQueue: Promise<unknown> = Promise.resolve();

  async function encodePayload(payload: ProtocolPayload): Promise<string> {
    const parsed = protocolSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error('invalid message payload');
    }

    const plaintext = encoder.encode(JSON.stringify(parsed.data));
    if (plaintext.length > maxPayloadBytes) {
      throw new Error('message exceeds maximum envelope size');
    }
    if (sentSequence >= Number.MAX_SAFE_INTEGER) {
      throw new Error('outbound sequence exhausted');
    }

    const sequence = sentSequence + 1;
    const padded = pad(plaintext);
    const sealed = await seal(key, aadFor(topic, version, sequence), padded);
    const wire: WireEnvelope = {
      v: version,
      seq: sequence,
      iv: bytesToBase64Url(sealed.iv),
      ct: bytesToBase64Url(sealed.ct),
    };
    const raw = JSON.stringify(wire);
    if (raw.length > maxEnvelopeCharacters) {
      throw new Error('message exceeds maximum envelope size');
    }
    sentSequence = sequence;
    return raw;
  }

  async function decodeEnvelope(raw: string): Promise<ProtocolPayload> {
    const envelope = parseEnvelope(raw);
    if (envelope.v !== version) {
      throw new Error('unsupported envelope version');
    }
    if (envelope.seq !== receivedSequence + 1) {
      throw new Error('unexpected envelope sequence');
    }

    const sealed: Sealed = {
      iv: base64UrlToBytes(envelope.iv),
      ct: base64UrlToBytes(envelope.ct),
    };
    let plaintext: Uint8Array<ArrayBuffer>;
    try {
      plaintext = await open(key, aadFor(topic, envelope.v, envelope.seq), sealed);
    } catch {
      throw new Error('unable to open envelope');
    }

    const payload = parsePayload(plaintext);
    receivedSequence = envelope.seq;
    return payload;
  }

  return {
    encode(payload) {
      const result = encodeQueue.then(() => encodePayload(payload));
      encodeQueue = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    },

    decode(raw) {
      const result = decodeQueue.then(() => decodeEnvelope(raw));
      decodeQueue = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    },
  };
}
