/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { describe, expect, it } from 'vitest';
import { handleCommand, initialCommandState, rotateLocalKey } from '../../src/commands/handlers.ts';
import { commandNames, parseInput } from '../../src/commands/parser.ts';

describe('slash command parser', () => {
  it('recognizes the complete command map case insensitively', () => {
    expect(commandNames).toEqual([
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
    ]);
    for (const name of commandNames) {
      expect(parseInput(`/${name.toUpperCase()}`)).toEqual({ kind: 'command', name, args: [] });
    }
  });

  it('separates regular messages from commands and trims outer whitespace', () => {
    expect(parseInput('  hello station  ')).toEqual({ kind: 'message', text: 'hello station' });
    expect(parseInput('   ')).toEqual({ kind: 'empty' });
    expect(parseInput('/time')).toEqual({ kind: 'command', name: 'time', args: [] });
  });

  it('tokenizes arguments with quoted spaces and escaped quotes', () => {
    expect(parseInput('/channel "north relay"')).toEqual({
      kind: 'command',
      name: 'channel',
      args: ['north relay'],
    });
    expect(parseInput("/nick 'ALPHA ONE'")).toEqual({
      kind: 'command',
      name: 'nick',
      args: ['ALPHA ONE'],
    });
    expect(parseInput('/key "abc\\"defgh"')).toEqual({
      kind: 'command',
      name: 'key',
      args: ['abc"defgh'],
    });
    expect(parseInput('/help channel')).toEqual({
      kind: 'command',
      name: 'help',
      args: ['channel'],
    });
  });

  it('reports unknown, malformed, and unterminated commands', () => {
    expect(parseInput('/unknown')).toEqual({ kind: 'error', message: 'unknown command: /unknown' });
    expect(parseInput('/')).toEqual({ kind: 'error', message: 'command name is missing' });
    expect(parseInput('/unit!')).toEqual({
      kind: 'error',
      message: 'command name must contain letters only',
    });
    expect(parseInput('/channel "unfinished')).toEqual({
      kind: 'error',
      message: 'unterminated quote in command',
    });
  });
});

describe('command handlers', () => {
  it('updates channel, mode, unit, nick, and hides configured keys', () => {
    const channel = handleCommand(
      { kind: 'command', name: 'channel', args: ['north-1'] },
      initialCommandState,
    );
    expect(channel.state.channel).toBe('north-1');

    const mode = handleCommand(
      { kind: 'command', name: 'mode', args: ['hardcore'] },
      channel.state,
    );
    const unit = handleCommand({ kind: 'command', name: 'unit', args: ['225'] }, mode.state);
    const nick = handleCommand({ kind: 'command', name: 'nick', args: ['bravo-2'] }, unit.state);
    const hiddenKey = 'a'.repeat(64);
    const key = handleCommand({ kind: 'command', name: 'key', args: [hiddenKey] }, nick.state);

    expect([mode.state.mode, unit.state.unit, nick.state.nick]).toEqual([
      'hardcore',
      225,
      'BRAVO-2',
    ]);
    expect(key.state.key).toBe(hiddenKey);
    expect(key.output).not.toContain(key.state.key);
    expect(handleCommand({ kind: 'command', name: 'key', args: [] }, key.state).output).toBe(
      'key: set (hidden)',
    );
    expect(
      handleCommand({ kind: 'command', name: 'key', args: ['A'.repeat(43)] }, initialCommandState)
        .state.key,
    ).toBe('A'.repeat(43));
  });

  it('rotates a local 256 bit key without exposing its value', () => {
    const first = rotateLocalKey(initialCommandState);
    const second = rotateLocalKey(first.state);

    expect(first.state.key).toMatch(/^[0-9a-f]{64}$/);
    expect(first.state.key).not.toBe(second.state.key);
    expect(first.output).not.toContain(first.state.key);
    expect(first.output).toContain('out of band');
  });

  it('restricts operation to the supported modes', () => {
    for (const mode of ['standard', 'hardcore', 'helper']) {
      expect(
        handleCommand({ kind: 'command', name: 'mode', args: [mode] }, initialCommandState).state
          .mode,
      ).toBe(mode);
    }
    expect(
      handleCommand({ kind: 'command', name: 'mode', args: ['unknown'] }, initialCommandState)
        .output,
    ).toContain('must be standard');
  });

  it('handles information, clear, share, and quit commands', () => {
    expect(
      handleCommand({ kind: 'command', name: 'whois', args: ['alpha-1'] }, initialCommandState)
        .output,
    ).toContain('local station');
    expect(
      handleCommand(
        { kind: 'command', name: 'time', args: [] },
        initialCommandState,
        new Date('2026-11-28T14:22:00Z'),
      ).output,
    ).toBe('1422Z / 281422Z NOV 26');
    expect(
      handleCommand({ kind: 'command', name: 'clear', args: [] }, initialCommandState).effect,
    ).toBe('clear');
    expect(
      handleCommand({ kind: 'command', name: 'share', args: [] }, initialCommandState).effect,
    ).toBe('share');
    expect(
      handleCommand({ kind: 'command', name: 'quit', args: [] }, initialCommandState),
    ).toMatchObject({
      state: { closed: true },
      effect: 'quit',
    });
  });

  it('rejects invalid values and argument counts', () => {
    expect(
      handleCommand({ kind: 'command', name: 'unit', args: ['0'] }, initialCommandState).output,
    ).toContain('integer from 1');
    expect(
      handleCommand({ kind: 'command', name: 'nick', args: ['two words'] }, initialCommandState)
        .output,
    ).toContain('nick must');
    expect(
      handleCommand({ kind: 'command', name: 'key', args: ['short'] }, initialCommandState).output,
    ).toContain('exactly 32 bytes');
    expect(
      handleCommand({ kind: 'command', name: 'clear', args: ['extra'] }, initialCommandState)
        .output,
    ).toContain('usage:');
    expect(
      handleCommand({ kind: 'command', name: 'help', args: ['missing'] }, initialCommandState)
        .output,
    ).toContain('unknown command');
  });
});
