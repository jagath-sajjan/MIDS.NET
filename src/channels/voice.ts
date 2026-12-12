/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
const toneFrequencyHz = 600;
const envelopeRampSeconds = 0.005;
const outputGain = 0.18;

export type VoiceSchedule = {
  tones: number;
  durationSeconds: number;
};

export class VoicePresenter {
  private context: AudioContext | undefined;
  private readonly contextFactory: () => AudioContext;

  constructor(contextFactory: () => AudioContext = () => new AudioContext()) {
    this.contextFactory = contextFactory;
  }

  get isUnlocked(): boolean {
    return this.context?.state === 'running';
  }

  async unlock(): Promise<void> {
    this.context ??= this.contextFactory();
    if (this.context.state === 'suspended') {
      await this.context.resume();
    }
    if (this.context.state !== 'running') {
      throw new Error('audio context is not running');
    }
  }

  play(sequence: string, unitMs: number): VoiceSchedule {
    if (this.context?.state !== 'running') {
      throw new Error('unlock audio from a user gesture before playing');
    }
    if (!Number.isSafeInteger(unitMs) || unitMs < 1 || unitMs > 10_000) {
      throw new Error('voice unit must be an integer from 1 to 10000 milliseconds');
    }
    if (!/^[.\-/ ]+$/.test(sequence)) {
      throw new Error('voice sequence may contain dots, dashes, and separators only');
    }

    const unitSeconds = Math.max(0.02, unitMs / 1000);
    const startAt = this.context.currentTime;
    let cursor = startAt;
    let tones = 0;

    for (const symbol of sequence) {
      if (symbol === '.' || symbol === '-') {
        const duration = unitSeconds * (symbol === '.' ? 1 : 3);
        this.scheduleTone(cursor, duration);
        cursor += duration + unitSeconds;
        tones += 1;
      } else if (symbol === ' ') {
        cursor += unitSeconds * 2;
      } else if (symbol === '/') {
        cursor += unitSeconds * 6;
      }
    }

    return { tones, durationSeconds: cursor - startAt };
  }

  async close(): Promise<void> {
    const context = this.context;
    this.context = undefined;
    if (context !== undefined && context.state !== 'closed') {
      await context.close();
    }
  }

  private scheduleTone(startAt: number, duration: number): void {
    const context = this.context;
    if (context === undefined) {
      throw new Error('audio context is not available');
    }

    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const endAt = startAt + duration;
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(toneFrequencyHz, startAt);
    gain.gain.setValueAtTime(0, startAt);
    gain.gain.linearRampToValueAtTime(outputGain, startAt + envelopeRampSeconds);
    gain.gain.linearRampToValueAtTime(0, endAt - envelopeRampSeconds);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(startAt);
    oscillator.stop(endAt);
  }
}
