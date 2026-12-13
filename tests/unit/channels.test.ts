/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { describe, expect, it } from 'vitest';
import { lightTimeline, LightPresenter } from '../../src/channels/light.ts';
import { TapKeyController } from '../../src/channels/tap.ts';
import { VoicePresenter } from '../../src/channels/voice.ts';

type AudioEvent = { value: number; time: number; kind: 'set' | 'ramp' };

class FakeAudioParam {
  readonly events: AudioEvent[] = [];

  setValueAtTime(value: number, time: number): void {
    this.events.push({ value, time, kind: 'set' });
  }

  linearRampToValueAtTime(value: number, time: number): void {
    this.events.push({ value, time, kind: 'ramp' });
  }
}

describe('tap key presenter', () => {
  it('classifies short and long presses at the dot dash threshold', () => {
    const symbols: string[] = [];
    const tap = new TapKeyController((symbol) => {
      symbols.push(symbol);
    }, 180);

    tap.press(100);
    expect(tap.isPressed).toBe(true);
    expect(tap.release(459)).toBe('.');
    tap.press(500);
    expect(tap.release(860)).toBe('-');
    expect(symbols).toEqual(['.', '-']);
    expect(tap.release(900)).toBeUndefined();
  });

  it('maps the same short and long presses onto binary symbols', () => {
    const symbols: string[] = [];
    const tap = new TapKeyController(
      (symbol) => {
        symbols.push(symbol);
      },
      180,
      '0',
      '1',
    );

    tap.press(0);
    expect(tap.release(200)).toBe('0');
    tap.press(300);
    expect(tap.release(800)).toBe('1');
    tap.setSymbols('.', '-');
    tap.press(900);
    expect(tap.release(1_000)).toBe('.');
    expect(symbols).toEqual(['0', '1', '.']);
  });

  it('ignores repeated keydown and supports cancellation and unit updates', () => {
    const symbols: string[] = [];
    const tap = new TapKeyController((symbol) => {
      symbols.push(symbol);
    }, 180);

    tap.press(0);
    tap.press(100);
    expect(tap.release(200)).toBe('.');
    tap.press(300);
    tap.cancel();
    expect(tap.isPressed).toBe(false);
    expect(tap.release(600)).toBeUndefined();
    expect(() => {
      tap.setUnit(0);
    }).toThrow('tap unit must be an integer');
    expect(symbols).toEqual(['.']);
  });
});

describe('light presenter', () => {
  it('stretches units to at least 180ms and creates dot dash gaps', () => {
    expect(lightTimeline('.-', 90)).toEqual([
      { on: true, durationMs: 180 },
      { on: false, durationMs: 180 },
      { on: true, durationMs: 540 },
      { on: false, durationMs: 180 },
    ]);
    expect(lightTimeline('. / -', 200).map(({ durationMs }) => durationMs)).toEqual([
      200, 200, 400, 1200, 400, 600, 200,
    ]);
  });

  it('requires the warning opt in and Escape cancellation turns the flash off', async () => {
    const changes: Array<[boolean, boolean]> = [];
    const presenter = new LightPresenter((on, reduced) => changes.push([on, reduced]));
    await expect(presenter.play('.', 180, false)).rejects.toThrow(
      'light warning must be accepted before flashing',
    );

    const playback = presenter.play('.', 180, true, true);
    await Promise.resolve();
    expect(changes).toContainEqual([true, true]);
    presenter.stop();
    await playback;
    expect(changes.at(-1)).toEqual([false, false]);
  });

  it('rejects invalid and empty light patterns', async () => {
    expect(() => lightTimeline('x', 180)).toThrow('light sequence may contain');
    const presenter = new LightPresenter(() => {});
    await expect(presenter.play(' ', 180, true)).rejects.toThrow('light sequence is empty');
  });
});

describe('voice presenter', () => {
  it('unlocks on request and schedules 600hz sine tones from currentTime with ramps', async () => {
    const oscillators: Array<{
      type: OscillatorType;
      frequency: FakeAudioParam;
      startAt: number | undefined;
      stopAt: number | undefined;
    }> = [];
    const gains: FakeAudioParam[] = [];
    let contextState: AudioContextState = 'suspended';
    const context = {
      get state() {
        return contextState;
      },
      currentTime: 12,
      destination: {},
      resume: () => {
        contextState = 'running';
        return Promise.resolve();
      },
      close: () => {
        contextState = 'closed';
        return Promise.resolve();
      },
      createOscillator: () => {
        const node = {
          type: 'sine' as OscillatorType,
          frequency: new FakeAudioParam(),
          startAt: undefined as number | undefined,
          stopAt: undefined as number | undefined,
          connect: () => {},
          start: (time: number) => {
            node.startAt = time;
          },
          stop: (time: number) => {
            node.stopAt = time;
          },
        };
        oscillators.push(node);
        return node;
      },
      createGain: () => {
        const node = {
          gain: new FakeAudioParam(),
          connect: () => {},
        };
        gains.push(node.gain);
        return node;
      },
    } as unknown as AudioContext;
    const voice = new VoicePresenter(() => context);

    expect(() => voice.play('.', 0)).toThrow('voice unit must be an integer');
    const auto = voice.play('.', 180);
    expect(auto.tones).toBe(1);
    expect(voice.isUnlocked).toBe(true);
    oscillators.length = 0;
    gains.length = 0;
    await voice.unlock();
    const schedule = voice.play('.-', 100);

    expect(schedule.tones).toBe(2);
    expect(schedule.durationSeconds).toBeCloseTo(0.6);
    expect(
      oscillators.map(({ type, frequency, startAt, stopAt }) => ({
        type,
        frequency: frequency.events[0]?.value,
        startAt,
        stopAt,
      })),
    ).toEqual([
      { type: 'sine', frequency: 600, startAt: 12, stopAt: 12.1 },
      { type: 'sine', frequency: 600, startAt: 12.2, stopAt: 12.5 },
    ]);
    expect(gains[0]?.events.map(({ kind, value }) => [kind, value])).toEqual([
      ['set', 0],
      ['ramp', 0.18],
      ['ramp', 0],
    ]);
    expect(gains[0]?.events[0]?.time).toBe(12);
    expect(gains[0]?.events[1]?.time).toBeCloseTo(12.005);
    expect(gains[0]?.events[2]?.time).toBeCloseTo(12.095);
    expect(voice.isUnlocked).toBe(true);
  });

  it('rejects invalid voice sequences and units', async () => {
    const context = {
      state: 'running',
      currentTime: 0,
      destination: {},
      createOscillator: () => ({
        type: 'sine',
        frequency: new FakeAudioParam(),
        connect: () => {},
        start: () => {},
        stop: () => {},
      }),
      createGain: () => ({ gain: new FakeAudioParam(), connect: () => {} }),
      resume: async () => {},
      close: async () => {},
    } as unknown as AudioContext;
    const voice = new VoicePresenter(() => context);
    await voice.unlock();
    expect(() => voice.play('.', 0)).toThrow('voice unit must be an integer');
    expect(() => voice.play('x', 180)).toThrow('voice sequence may contain');
  });

  it('speaks nato payloads in a military voice over radio static', async () => {
    const sources: Array<{ startAt: number | undefined; stopAt: number | undefined }> = [];
    const context = {
      state: 'running',
      currentTime: 5,
      sampleRate: 8_000,
      destination: {},
      createBuffer: (_channels: number, frames: number) => ({
        getChannelData: () => new Float32Array(frames),
      }),
      createBufferSource: () => {
        const node = {
          buffer: undefined as unknown,
          connect: () => {},
          startAt: undefined as number | undefined,
          stopAt: undefined as number | undefined,
          start: (time: number) => {
            node.startAt = time;
          },
          stop: (time: number) => {
            node.stopAt = time;
          },
        };
        sources.push(node);
        return node;
      },
      createGain: () => ({ gain: new FakeAudioParam(), connect: () => {} }),
      createBiquadFilter: () => ({
        type: 'bandpass',
        frequency: new FakeAudioParam(),
        Q: new FakeAudioParam(),
        connect: () => {},
      }),
      resume: async () => {},
      close: async () => {},
    } as unknown as AudioContext;
    const spoken: Array<{ text: string; rate: number; pitch: number; volume: number }> = [];
    let cancelled = false;
    const voice = new VoicePresenter(
      () => context,
      () => ({
        speak: (request) => {
          spoken.push(request);
        },
        cancel: () => {
          cancelled = true;
        },
      }),
    );

    await voice.unlock();
    const schedule = voice.playNato('ALFA / BRAVO');

    expect(schedule.words).toBe(2);
    expect(schedule.spoken).toBe(true);
    expect(schedule.durationSeconds).toBeGreaterThan(1);
    expect(cancelled).toBe(true);
    expect(spoken).toEqual([{ text: 'ALFA. , BRAVO.', rate: 0.8, pitch: 0.55, volume: 1 }]);
    expect(sources).toHaveLength(1);
    expect(sources[0]?.startAt).toBe(5);
    expect(sources[0]?.stopAt).toBeCloseTo(5 + schedule.durationSeconds);
    expect(() => voice.playNato('ALFA 1')).toThrow('voice message may contain NATO words only');
    expect(() => voice.playNato('/')).toThrow('voice message is empty');
  });
});
