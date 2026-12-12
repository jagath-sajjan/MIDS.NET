/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
export const commandNames = [
  'help',
  'channel',
  'key',
  'mode',
  'unit',
  'nick',
  'whois',
  'time',
  'clear',
  'share',
  'quit',
] as const;

export type CommandName = (typeof commandNames)[number];

export type ParsedInput =
  | { kind: 'empty' }
  | { kind: 'message'; text: string }
  | { kind: 'command'; name: CommandName; args: string[] }
  | { kind: 'error'; message: string };

function tokenize(value: string): string[] | undefined {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | undefined;
  let escaped = false;
  let tokenStarted = false;

  for (const character of value) {
    if (escaped) {
      current += character;
      escaped = false;
      tokenStarted = true;
    } else if (character === '\\' && quote !== undefined) {
      escaped = true;
    } else if (quote !== undefined) {
      if (character === quote) {
        quote = undefined;
      } else {
        current += character;
      }
      tokenStarted = true;
    } else if (character === '"' || character === "'") {
      quote = character;
      tokenStarted = true;
    } else if (/\s/.test(character)) {
      if (tokenStarted) {
        tokens.push(current);
        current = '';
        tokenStarted = false;
      }
    } else {
      current += character;
      tokenStarted = true;
    }
  }

  if (quote !== undefined || escaped) {
    return undefined;
  }
  if (tokenStarted) {
    tokens.push(current);
  }
  return tokens;
}

export function parseInput(input: string): ParsedInput {
  const value = input.trim();
  if (value.length === 0) {
    return { kind: 'empty' };
  }
  if (!value.startsWith('/')) {
    return { kind: 'message', text: value };
  }

  const tokens = tokenize(value.slice(1));
  if (tokens === undefined) {
    return { kind: 'error', message: 'unterminated quote in command' };
  }
  const command = tokens.shift()?.toLowerCase();
  if (command === undefined || command.length === 0) {
    return { kind: 'error', message: 'command name is missing' };
  }
  if (!/^[a-z]+$/.test(command)) {
    return { kind: 'error', message: 'command name must contain letters only' };
  }
  if (!(commandNames as readonly string[]).includes(command)) {
    return { kind: 'error', message: `unknown command: /${command}` };
  }
  return { kind: 'command', name: command as CommandName, args: tokens };
}
