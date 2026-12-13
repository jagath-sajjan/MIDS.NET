/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
const toneFrequencyHz = 600;
const envelopeRampSeconds = 0.005;
const outputGain = 0.18;
const staticGain = 0.05;

export type VoiceSchedule = {
  tones: number;
  durationSeconds: number;
};

export type NatoVoiceSchedule = {
  words: number;
  durationSeconds: number;
  spoken: boolean;
};

type SpeechRequest = {
  text: string;
  rate: number;
  pitch: number;
  volume: number;
};

type SpeechPort = {
  speak: (request: SpeechRequest) => void;
  cancel: () => void;
};

function defaultSpeechPort(): SpeechPort | undefined {
  if (typeof window === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') {
    return undefined;
  }
  const synthesis = window.speechSynthesis;
  return {
    speak: ({ text, rate, pitch, volume }) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = rate;
      utterance.pitch = pitch;
      utterance.volume = volume;
      const voices = synthesis.getVoices();
      const preferred =
        voices.find(
          (voice) => /^en[-_]GB/i.test(voice.lang) && /male|daniel|arthur/i.test(voice.name),
        ) ??
        voices.find((voice) => /^en[-_]GB/i.test(voice.lang)) ??
        voices.find((voice) => /^en/i.test(voice.lang));
      if (preferred !== undefined) {
        utterance.voice = preferred;
      }
      synthesis.speak(utterance);
    },
    cancel: () => {
      synthesis.cancel();
    },
  };
}

export class VoicePresenter {
  private context: AudioContext | undefined;
  private readonly contextFactory: () => AudioContext;
  private readonly speechFactory: () => SpeechPort | undefined;

  constructor(
    contextFactory: () => AudioContext = () => new AudioContext(),
    speechFactory: () => SpeechPort | undefined = defaultSpeechPort,
  ) {
    this.contextFactory = contextFactory;
    this.speechFactory = speechFactory;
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
    if (!Number.isSafeInteger(unitMs) || unitMs < 1 || unitMs > 10_000) {
      throw new Error('voice unit must be an integer from 1 to 10000 milliseconds');
    }
    if (!/^[.\-/ ]+$/.test(sequence)) {
      throw new Error('voice sequence may contain dots, dashes, and separators only');
    }

    const context = this.ensureContext();
    const unitSeconds = Math.max(0.02, unitMs / 1000);
    const startAt = context.currentTime;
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

  playNato(payload: string): NatoVoiceSchedule {
    const trimmed = payload.trim();
    const parts = trimmed.split(' ').filter((part) => part.length > 0);
    if (parts.length === 0) {
      throw new Error('voice message is empty');
    }
    if (!/^[A-Z/ ]+$/.test(trimmed)) {
      throw new Error('voice message may contain NATO words only');
    }

    const words = parts.filter((part) => part !== '/');
    if (words.length === 0) {
      throw new Error('voice message is empty');
    }

    const context = this.ensureContext();
    const durationSeconds = parts.reduce(
      (total, part) =>
        part === '/' ? total + 0.35 : total + Math.max(0.45, part.length * 0.075) + 0.12,
      0,
    );
    this.scheduleStatic(context.currentTime, durationSeconds);

    const speech = this.speechFactory();
    if (speech !== undefined) {
      speech.cancel();
      speech.speak({
        text: parts.map((part) => (part === '/' ? ',' : `${part}.`)).join(' '),
        rate: 0.8,
        pitch: 0.55,
        volume: 1,
      });
    }

    return { words: words.length, durationSeconds, spoken: speech !== undefined };
  }

  async close(): Promise<void> {
    this.speechFactory()?.cancel();
    const context = this.context;
    this.context = undefined;
    if (context !== undefined && context.state !== 'closed') {
      await context.close();
    }
  }

  private ensureContext(): AudioContext {
    this.context ??= this.contextFactory();
    if (this.context.state === 'suspended') {
      void this.context.resume().catch(() => undefined);
    }
    return this.context;
  }

  private scheduleStatic(startAt: number, duration: number): void {
    const context = this.context;
    if (context === undefined || typeof context.createBuffer !== 'function') {
      return;
    }

    const sampleRate = context.sampleRate > 0 ? context.sampleRate : 44_100;
    const frames = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = context.createBuffer(1, frames, sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < data.length; index += 1) {
      data[index] = (Math.random() * 2 - 1) * 0.35;
    }

    const source = context.createBufferSource();
    source.buffer = buffer;
    const gain = context.createGain();
    const endAt = startAt + duration;
    gain.gain.setValueAtTime(0, startAt);
    gain.gain.linearRampToValueAtTime(staticGain, startAt + 0.02);
    gain.gain.setValueAtTime(staticGain, Math.max(startAt + 0.02, endAt - 0.05));
    gain.gain.linearRampToValueAtTime(0, endAt);

    if (typeof context.createBiquadFilter === 'function') {
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1_800, startAt);
      filter.Q.setValueAtTime(0.8, startAt);
      source.connect(filter);
      filter.connect(gain);
    } else {
      source.connect(gain);
    }
    gain.connect(context.destination);
    source.start(startAt);
    source.stop(endAt);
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
