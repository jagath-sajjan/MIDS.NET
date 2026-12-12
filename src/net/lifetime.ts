/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
export const idleLimitMs = 15 * 60 * 1000;
export const totalLimitMs = 4 * 60 * 60 * 1000;

export type LifetimeExpiry = 'idle' | 'total' | null;

export type LifetimeState = {
  idleRemainingMs: number;
  totalRemainingMs: number;
  expired: LifetimeExpiry;
};

export function lifetimeState(startedAt: number, lastActivity: number, now: number): LifetimeState {
  const elapsedSinceActivity = Math.max(0, now - lastActivity);
  const elapsedSinceStart = Math.max(0, now - startedAt);
  const idleRemainingMs = Math.max(0, idleLimitMs - elapsedSinceActivity);
  const totalRemainingMs = Math.max(0, totalLimitMs - elapsedSinceStart);
  let expired: LifetimeExpiry = null;
  if (totalRemainingMs === 0) {
    expired = 'total';
  } else if (idleRemainingMs === 0) {
    expired = 'idle';
  }
  return { idleRemainingMs, totalRemainingMs, expired };
}

export function formatCountdown(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(
      seconds,
    ).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
