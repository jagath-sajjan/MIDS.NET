/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { base64UrlToBytes } from '../core/crypto/b64url.ts';
import { bytesToHex } from '../core/crypto/hex.ts';
import { dtg, mil } from '../core/time.ts';
import type { CommandName, ParsedInput } from './parser.ts';

type CommandInvocation = Extract<ParsedInput, { kind: 'command' }>;

export type CommandState = {
  channel: string;
  key: string;
  mode: string;
  unit: number;
  nick: string;
  closed: boolean;
};

export type CommandEffect = 'none' | 'clear' | 'share' | 'quit';

export type CommandResult = {
  state: CommandState;
  output: string;
  effect: CommandEffect;
};

export const initialCommandState: CommandState = {
  channel: 'local-console',
  key: '',
  mode: 'standard',
  unit: 180,
  nick: 'ALPHA-1',
  closed: false,
};

const helpText: Record<CommandName, string> = {
  help: '/help [command] — show available commands',
  channel: '/channel [name] — show or set the channel',
  key: '/key <64 hex or 43 base64url chars> — set a key without echoing it',
  mode: '/mode [name] — show or set the operating mode',
  unit: '/unit [milliseconds] — show or set the timing unit',
  nick: '/nick [name] — show or set the local callsign',
  whois: '/whois <name> — inspect a station',
  time: '/time — show UTC military time and date',
  clear: '/clear — clear terminal scrollback',
  share: '/share — create a room invitation',
  quit: '/quit — close the local terminal',
};

function failure(state: CommandState, output: string): CommandResult {
  return { state, output, effect: 'none' };
}

function noArguments(command: CommandInvocation, state: CommandState): CommandResult | undefined {
  return command.args.length === 0 ? undefined : failure(state, `usage: ${helpText[command.name]}`);
}

function validName(value: string, maximum = 48): boolean {
  return value.length > 0 && value.length <= maximum && /^[a-z0-9_-]+$/i.test(value);
}

function validRoomKey(value: string): boolean {
  if (/^[0-9a-f]{64}$/i.test(value)) {
    return true;
  }
  try {
    return base64UrlToBytes(value).length === 32;
  } catch {
    return false;
  }
}

export function rotateLocalKey(state: CommandState): CommandResult {
  const keyBytes = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(32)));
  return {
    state: { ...state, key: bytesToHex(keyBytes) },
    output: 'local key rotated; distribute it out of band',
    effect: 'none',
  };
}

export function handleCommand(
  command: CommandInvocation,
  state: CommandState,
  now: Date = new Date(),
): CommandResult {
  const noArgs = noArguments(command, state);
  switch (command.name) {
    case 'help': {
      if (command.args.length > 1) {
        return failure(state, 'usage: /help [command]');
      }
      const target = command.args[0]?.replace(/^\//, '').toLowerCase();
      if (target !== undefined && !Object.hasOwn(helpText, target)) {
        return failure(state, `unknown command: /${target}`);
      }
      return {
        state,
        output:
          target === undefined
            ? Object.values(helpText).join('  ')
            : helpText[target as CommandName],
        effect: 'none',
      };
    }
    case 'channel': {
      if (command.args.length > 1) {
        return failure(state, 'usage: /channel [name]');
      }
      const channel = command.args[0];
      if (channel === undefined) {
        return failure(state, `channel: ${state.channel}`);
      }
      if (!validName(channel)) {
        return failure(state, 'channel name must use letters, numbers, dash, or underscore');
      }
      return { state: { ...state, channel }, output: `channel set: ${channel}`, effect: 'none' };
    }
    case 'key': {
      if (command.args.length > 1) {
        return failure(state, 'usage: /key [value]');
      }
      const value = command.args[0];
      if (value === undefined) {
        return failure(state, state.key.length === 0 ? 'key: not set' : 'key: set (hidden)');
      }
      if (!validRoomKey(value)) {
        return failure(state, 'key must encode exactly 32 bytes as hex or base64url');
      }
      return {
        state: { ...state, key: value },
        output: 'key configured (value hidden)',
        effect: 'none',
      };
    }
    case 'mode': {
      if (command.args.length > 1) {
        return failure(state, 'usage: /mode [name]');
      }
      const mode = command.args[0];
      if (mode === undefined) {
        return failure(state, `mode: ${state.mode}`);
      }
      const normalizedMode = mode.toLowerCase();
      if (!['standard', 'hardcore', 'helper'].includes(normalizedMode)) {
        return failure(state, 'mode must be standard, hardcore, or helper');
      }
      return {
        state: { ...state, mode: normalizedMode },
        output: `mode set: ${normalizedMode}`,
        effect: 'none',
      };
    }
    case 'unit': {
      if (command.args.length > 1) {
        return failure(state, 'usage: /unit [milliseconds]');
      }
      const value = command.args[0];
      if (value === undefined) {
        return failure(state, `unit: ${String(state.unit)} ms`);
      }
      const unit = Number(value);
      if (!Number.isSafeInteger(unit) || unit < 1 || unit > 10_000) {
        return failure(state, 'unit must be an integer from 1 to 10000 milliseconds');
      }
      return { state: { ...state, unit }, output: `unit set: ${String(unit)} ms`, effect: 'none' };
    }
    case 'nick': {
      if (command.args.length > 1) {
        return failure(state, 'usage: /nick [name]');
      }
      const nick = command.args[0];
      if (nick === undefined) {
        return failure(state, `nick: ${state.nick}`);
      }
      if (!validName(nick, 16)) {
        return failure(state, 'nick must be 1 to 16 letters, numbers, dash, or underscore');
      }
      return {
        state: { ...state, nick: nick.toUpperCase() },
        output: `nick set: ${nick.toUpperCase()}`,
        effect: 'none',
      };
    }
    case 'whois': {
      if (command.args.length !== 1) {
        return failure(state, 'usage: /whois <name>');
      }
      const subject = command.args[0];
      if (subject === undefined || !validName(subject, 48)) {
        return failure(state, 'invalid station name');
      }
      if (subject.toUpperCase() === state.nick) {
        return failure(
          state,
          `${state.nick} — local station; mode ${state.mode}; unit ${String(state.unit)} ms`,
        );
      }
      return failure(state, `${subject.toUpperCase()} — no peer information available`);
    }
    case 'time': {
      if (noArgs !== undefined) {
        return noArgs;
      }
      return failure(state, `${mil(now)} / ${dtg(now)}`);
    }
    case 'clear': {
      if (noArgs !== undefined) {
        return noArgs;
      }
      return { state, output: '', effect: 'clear' };
    }
    case 'share': {
      if (noArgs !== undefined) {
        return noArgs;
      }
      return { state, output: 'room sharing is not available in local mode', effect: 'share' };
    }
    case 'quit': {
      if (noArgs !== undefined) {
        return noArgs;
      }
      return { state: { ...state, closed: true }, output: 'local terminal closed', effect: 'quit' };
    }
  }
}
