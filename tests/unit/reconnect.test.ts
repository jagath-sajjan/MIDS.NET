/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { describe, expect, it } from 'vitest';
import { maximumReconnectAttempts, reconnectDelay } from '../../src/net/reconnect.ts';

describe('reconnect backoff', () => {
  it('uses exponential equal jitter from the initial delay', () => {
    expect(reconnectDelay(0, () => 0)).toBe(250);
    expect(reconnectDelay(0, () => 1)).toBe(500);
    expect(reconnectDelay(1, () => 1)).toBe(1000);
    expect(reconnectDelay(2, () => 1)).toBe(2000);
  });

  it('caps the delay and limits automatic attempts', () => {
    expect(reconnectDelay(16, () => 1)).toBe(30_000);
    expect(maximumReconnectAttempts).toBe(5);
  });

  it('rejects invalid attempts and random samples', () => {
    expect(() => reconnectDelay(-1)).toThrow('reconnect attempt must be a non negative integer');
    expect(() => reconnectDelay(1.5)).toThrow('reconnect attempt must be a non negative integer');
    expect(() => reconnectDelay(0, () => Number.NaN)).toThrow(
      'random sample must be between zero and one',
    );
    expect(() => reconnectDelay(0, () => 1.1)).toThrow(
      'random sample must be between zero and one',
    );
  });
});
