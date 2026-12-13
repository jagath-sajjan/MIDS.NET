/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { isValidPayload, validatePayload } from './payload.ts';
import { encodeForCode, type CodeId } from './selection.ts';

const rawPayloadCodes: ReadonlySet<CodeId> = new Set(['morse', 'nato', 'bin', 'hex']);
const asIsToggleCodes: ReadonlySet<CodeId> = new Set(['atbash', 'caesar', 'vigenere']);

export type PreparedPayload = {
  payload: string;
  asIs: boolean;
};

export function supportsRawPayload(code: CodeId): boolean {
  return rawPayloadCodes.has(code);
}

export function supportsAsIsToggle(code: CodeId): boolean {
  return asIsToggleCodes.has(code);
}

export function preparePayload(
  text: string,
  code: CodeId,
  key: string,
  sendAsIs = false,
): PreparedPayload {
  const payloadCase = code === 'hex' ? text : text.toUpperCase();

  if (sendAsIs) {
    validatePayload(code, payloadCase);
    return { payload: payloadCase, asIs: true };
  }

  if (supportsRawPayload(code) && isValidPayload(code, payloadCase)) {
    return { payload: payloadCase, asIs: true };
  }

  const payload = encodeForCode(text.toUpperCase(), code, key);
  validatePayload(code, payload);
  return { payload, asIs: false };
}
