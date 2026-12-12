/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { describe, expect, it, vi } from 'vitest';
import { bytesToBase64Url } from '../../src/core/crypto/b64url.ts';
import {
  dropNetLink,
  formatNetLink,
  netId,
  parseNetLink,
  readNetLink,
} from '../../src/net/link.ts';

const secret = new Uint8Array(32).fill(11);
const secretText = bytesToBase64Url(secret);

describe('net link', () => {
  it('formats and parses a fragment link without a room name', () => {
    const link = formatNetLink(secret, 'https://mids.jagath.work');
    expect(link).toBe(`https://mids.jagath.work/r#${secretText}`);
    expect([...parseNetLink(link).secret]).toEqual([...secret]);
  });

  it('accepts a bare secret and rejects query strings, paths, and schemes', () => {
    expect(parseNetLink(secretText).secretText).toBe(secretText);
    expect(() => parseNetLink(`https://mids.jagath.work/r?room=alpha#${secretText}`)).toThrow(
      'LINK INVALID',
    );
    expect(() => parseNetLink(`https://mids.jagath.work/console#${secretText}`)).toThrow(
      'LINK INVALID',
    );
    expect(() => parseNetLink(`mids://net#${secretText}`)).toThrow('LINK INVALID');
    expect(() => parseNetLink(`https://mids.jagath.work/r#${secretText.slice(0, 42)}`)).toThrow(
      'LINK INVALID',
    );
  });

  it('reads only a fragment on the net route and drops it with replaceState', () => {
    expect([...readNetLink({ pathname: '/r', search: '', hash: `#${secretText}` }).secret]).toEqual(
      [...secret],
    );
    expect(() => readNetLink({ pathname: '/r', search: '?room=alpha', hash: '' })).toThrow(
      'LINK INVALID',
    );
    expect(() => readNetLink({ pathname: '/', search: '', hash: `#${secretText}` })).toThrow(
      'LINK INVALID',
    );

    const replaceState = vi.fn();
    dropNetLink({ replaceState });
    expect(replaceState).toHaveBeenCalledWith(null, '', '/r');
  });

  it('shows only the first eight topic hex characters grouped by four', () => {
    expect(netId('mids:7a3b9fa2bbbbbbbb')).toBe('7A3B 9FA2');
    expect(netId('7a3b9fa2')).toBe('7A3B 9FA2');
    expect(netId('bad')).toBe('---- ----');
  });
});
