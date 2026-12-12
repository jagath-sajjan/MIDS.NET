/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { describe, expect, it, vi } from 'vitest';
import {
  fetchServiceStatus,
  parseServiceStatus,
  statusCheckIntervalMs,
  statusRequestTimeoutMs,
} from '../../src/net/service-status.ts';

describe('service status', () => {
  it('parses the public halt flag and message', () => {
    expect(parseServiceStatus({ halt: false, message: '' })).toEqual({ halt: false, message: '' });
    expect(parseServiceStatus({ halt: true, message: 'maintenance' })).toEqual({
      halt: true,
      message: 'maintenance',
    });
  });

  it('rejects malformed or oversized status documents', () => {
    expect(() => parseServiceStatus(null)).toThrow('invalid service status');
    expect(() => parseServiceStatus({ halt: 'true', message: '' })).toThrow(
      'invalid service status',
    );
    expect(() => parseServiceStatus({ halt: false, message: 4 })).toThrow('invalid service status');
    expect(() => parseServiceStatus({ halt: true, message: 'x'.repeat(281) })).toThrow(
      'invalid service status',
    );
  });

  it('fetches without caching and refreshes on a five minute cadence', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ halt: true, message: 'maintenance' }), { status: 200 }),
      );
    await expect(fetchServiceStatus(fetcher)).resolves.toEqual({
      halt: true,
      message: 'maintenance',
    });
    const requestOptions = fetcher.mock.calls[0]?.[1];
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(requestOptions?.cache).toBe('no-store');
    expect(requestOptions?.signal).toBeInstanceOf(AbortSignal);
    expect(statusCheckIntervalMs).toBe(5 * 60 * 1000);
    expect(statusRequestTimeoutMs).toBe(3000);
  });

  it('rejects unsuccessful status responses for callers to fail open', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('', { status: 503 }));
    await expect(fetchServiceStatus(fetcher)).rejects.toThrow('service status unavailable');
  });
});
