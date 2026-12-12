/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { base64UrlToBytes, bytesToBase64Url } from '../core/crypto/b64url.ts';

const secretPattern = /^[A-Za-z0-9_-]{43}$/;

export type NetLink = {
  secret: Uint8Array<ArrayBuffer>;
  secretText: string;
};

function validateSecret(secretText: string): NetLink {
  if (!secretPattern.test(secretText)) {
    throw new Error('LINK INVALID');
  }
  const secret = base64UrlToBytes(secretText);
  if (secret.length !== 32) {
    throw new Error('LINK INVALID');
  }
  if (bytesToBase64Url(secret) !== secretText) {
    throw new Error('LINK INVALID');
  }
  return { secret, secretText };
}

export function parseNetLink(value: string): NetLink {
  const input = value.trim();
  if (secretPattern.test(input)) {
    return validateSecret(input);
  }

  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new Error('LINK INVALID');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('LINK INVALID');
  }
  if (url.pathname !== '/r' && url.pathname !== '/r/') {
    throw new Error('LINK INVALID');
  }
  if (url.search.length > 0 || url.username.length > 0 || url.password.length > 0) {
    throw new Error('LINK INVALID');
  }
  if (url.hostname.length === 0 || !url.hash.startsWith('#')) {
    throw new Error('LINK INVALID');
  }
  return validateSecret(url.hash.slice(1));
}

export function formatNetLink(secret: Uint8Array<ArrayBuffer>, origin: string): string {
  if (secret.length !== 32) {
    throw new Error('net secret must be 32 bytes');
  }
  const url = new URL('/r', origin);
  url.hash = bytesToBase64Url(secret);
  return url.toString();
}

export function readNetLink(location: Pick<Location, 'pathname' | 'search' | 'hash'>): NetLink {
  if (location.pathname !== '/r' && location.pathname !== '/r/') {
    throw new Error('LINK INVALID');
  }
  if (location.search.length > 0 || !location.hash.startsWith('#')) {
    throw new Error('LINK INVALID');
  }
  return validateSecret(location.hash.slice(1));
}

export function dropNetLink(history: Pick<History, 'replaceState'>): void {
  history.replaceState(null, '', '/r');
}

export function netId(topic: string): string {
  const hex = (topic.startsWith('mids:') ? topic.slice(5) : topic).slice(0, 8).toUpperCase();
  if (!/^[0-9A-F]{8}$/.test(hex)) {
    return '---- ----';
  }
  return `${hex.slice(0, 4)} ${hex.slice(4)}`;
}
