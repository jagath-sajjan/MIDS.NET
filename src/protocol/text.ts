/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
export const maximumMessageLength = 280;

const printableAscii = /^[\u0020-\u007e]+$/;
const forbiddenPatterns = ['://', 'www.', 'data:', 'javascript:'];

function replaceControlCharacters(input: string): string {
  let output = '';
  for (const character of input) {
    const codePoint = character.codePointAt(0) ?? 0;
    output += codePoint < 0x20 || codePoint === 0x7f ? '' : character;
  }
  return output;
}

export function sanitizeMessageText(input: string): string {
  const normalized = replaceControlCharacters(input).replace(/\s+/g, ' ').trim();

  if (normalized.length === 0) {
    throw new Error('LINK INVALID');
  }
  if (normalized.length > maximumMessageLength) {
    throw new Error('LINK INVALID');
  }
  if (!printableAscii.test(normalized)) {
    throw new Error('LINK INVALID');
  }
  if (normalized.includes('<') || normalized.includes('>')) {
    throw new Error('LINK INVALID');
  }

  const lower = normalized.toLowerCase();
  if (forbiddenPatterns.some((pattern) => lower.includes(pattern))) {
    throw new Error('LINK INVALID');
  }

  return normalized;
}

export function isValidMessageText(input: string): boolean {
  try {
    sanitizeMessageText(input);
    return true;
  } catch {
    return false;
  }
}
