/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import type { CodeId } from './selection.ts';
import { natoWords } from './nato.ts';

export const maximumPayloadLength = 280;

const morsePayload = /^[.\-/ ]+$/;
const binaryPayload = /^[01 ]+$/;
const hexPayload = /^[0-9a-fA-F ]+$/;
const letterPayload = /^[A-Z0-9 !"#$%&'()*+,\-./:;=?@[\\\]^_`{|}~]+$/;

function validNatoPayload(payload: string): boolean {
  return payload.split(' ').every((word) => word === '/' || natoWords.has(word));
}

export function isValidPayload(code: CodeId, payload: string): boolean {
  if (payload.length === 0 || payload.length > maximumPayloadLength) {
    return false;
  }

  switch (code) {
    case 'morse':
      return morsePayload.test(payload) && /[.-]/.test(payload);
    case 'nato':
      return validNatoPayload(payload);
    case 'bin':
      return binaryPayload.test(payload);
    case 'hex':
      return hexPayload.test(payload);
    case 'caesar':
    case 'atbash':
    case 'vigenere':
      return letterPayload.test(payload);
  }
}

export function validatePayload(code: CodeId, payload: string): string {
  if (!isValidPayload(code, payload)) {
    throw new Error('invalid payload');
  }
  return payload;
}
