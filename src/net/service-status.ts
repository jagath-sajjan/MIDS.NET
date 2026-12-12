/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
export type ServiceStatus = {
  halt: boolean;
  message: string;
};

export const statusCheckIntervalMs = 5 * 60 * 1000;
export const statusRequestTimeoutMs = 3000;

export function parseServiceStatus(value: unknown): ServiceStatus {
  if (typeof value !== 'object' || value === null || !('halt' in value) || !('message' in value)) {
    throw new Error('invalid service status');
  }
  if (
    typeof value.halt !== 'boolean' ||
    typeof value.message !== 'string' ||
    value.message.length > 280
  ) {
    throw new Error('invalid service status');
  }
  return { halt: value.halt, message: value.message };
}

export async function fetchServiceStatus(fetcher: typeof fetch = fetch): Promise<ServiceStatus> {
  const response = await fetcher('/status.json', {
    cache: 'no-store',
    signal: AbortSignal.timeout(statusRequestTimeoutMs),
  });
  if (!response.ok) {
    throw new Error('service status unavailable');
  }
  return parseServiceStatus(await response.json());
}
