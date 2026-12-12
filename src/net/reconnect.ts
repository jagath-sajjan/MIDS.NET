/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
const baseDelayMs = 500;
const maximumDelayMs = 30_000;

export const maximumReconnectAttempts = 5;

export function reconnectDelay(attempt: number, random: () => number = Math.random): number {
  if (!Number.isSafeInteger(attempt) || attempt < 0) {
    throw new Error('reconnect attempt must be a non negative integer');
  }
  const sample = random();
  if (!Number.isFinite(sample) || sample < 0 || sample > 1) {
    throw new Error('random sample must be between zero and one');
  }

  const ceiling = Math.min(maximumDelayMs, baseDelayMs * 2 ** Math.min(attempt, 16));
  return Math.round(ceiling * (0.5 + sample * 0.5));
}
