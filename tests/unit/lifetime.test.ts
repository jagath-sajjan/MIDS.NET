/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { describe, expect, it } from 'vitest';
import {
  formatCountdown,
  idleLimitMs,
  lifetimeState,
  totalLimitMs,
} from '../../src/net/lifetime.ts';

describe('net lifetime', () => {
  it('uses a fifteen minute idle limit and a four hour total limit', () => {
    expect(idleLimitMs).toBe(15 * 60 * 1000);
    expect(totalLimitMs).toBe(4 * 60 * 60 * 1000);
  });

  it('counts down idle and total time', () => {
    const startedAt = 1000;
    const now = startedAt + 60_000;
    const state = lifetimeState(startedAt, startedAt, now);
    expect(state.idleRemainingMs).toBe(idleLimitMs - 60_000);
    expect(state.totalRemainingMs).toBe(totalLimitMs - 60_000);
    expect(state.expired).toBeNull();
  });

  it('expires on idle before total and reports total at the four hour mark', () => {
    const startedAt = 0;
    expect(lifetimeState(startedAt, 0, idleLimitMs - 1).expired).toBeNull();
    expect(lifetimeState(startedAt, 0, idleLimitMs).expired).toBe('idle');
    expect(lifetimeState(startedAt, totalLimitMs, totalLimitMs).expired).toBe('total');
  });

  it('formats countdowns for minutes and hours', () => {
    expect(formatCountdown(0)).toBe('00:00');
    expect(formatCountdown(59_000)).toBe('00:59');
    expect(formatCountdown(61_000)).toBe('01:01');
    expect(formatCountdown(3_600_000)).toBe('01:00:00');
    expect(formatCountdown(14_399_000)).toBe('03:59:59');
  });
});
