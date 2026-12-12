/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
const months = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const;

function assertValidDate(date: Date): void {
  if (Number.isNaN(date.getTime())) {
    throw new RangeError('invalid date');
  }
}

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

export function mil(date: Date = new Date()): string {
  assertValidDate(date);
  return `${twoDigits(date.getUTCHours())}${twoDigits(date.getUTCMinutes())}Z`;
}

export function dtg(date: Date = new Date()): string {
  assertValidDate(date);
  const month = months[date.getUTCMonth()];
  if (month === undefined) {
    throw new RangeError('invalid date');
  }
  return `${twoDigits(date.getUTCDate())}${twoDigits(date.getUTCHours())}${twoDigits(date.getUTCMinutes())}Z ${month} ${twoDigits(date.getUTCFullYear() % 100)}`;
}

export function ircLine(nick: string, text: string, date: Date = new Date()): string {
  if (nick.length === 0 || /[\r\n]/.test(nick)) {
    throw new Error('invalid irc nick');
  }
  if (/[\r\n]/.test(text)) {
    throw new Error('irc line text must be a single line');
  }
  const prefix = nick === 'SYSTEM' ? `* ${nick}` : `<${nick}>`;
  return `[${mil(date)}] ${prefix} ${text}`;
}
