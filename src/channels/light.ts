/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
export type LightStep = {
  on: boolean;
  durationMs: number;
};

export type LightChangeHandler = (on: boolean, reducedIntensity: boolean) => void;

export function lightTimeline(sequence: string, unitMs: number): LightStep[] {
  if (!Number.isSafeInteger(unitMs) || unitMs < 1 || unitMs > 10_000) {
    throw new Error('light unit must be an integer from 1 to 10000 milliseconds');
  }
  if (!/^[.\-/ ]*$/.test(sequence)) {
    throw new Error('light sequence may contain dots, dashes, and separators only');
  }

  const unit = Math.max(180, unitMs);
  const steps: LightStep[] = [];
  for (const symbol of sequence) {
    if (symbol === '.') {
      steps.push({ on: true, durationMs: unit }, { on: false, durationMs: unit });
    } else if (symbol === '-') {
      steps.push({ on: true, durationMs: unit * 3 }, { on: false, durationMs: unit });
    } else if (symbol === ' ') {
      steps.push({ on: false, durationMs: unit * 2 });
    } else if (symbol === '/') {
      steps.push({ on: false, durationMs: unit * 6 });
    }
  }
  return steps;
}

export class LightPresenter {
  private generation = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private finishDelay: (() => void) | undefined;
  private readonly onChange: LightChangeHandler;

  constructor(onChange: LightChangeHandler) {
    this.onChange = onChange;
  }

  async play(
    sequence: string,
    unitMs: number,
    warningAccepted: boolean,
    reducedIntensity = false,
  ): Promise<void> {
    if (!warningAccepted) {
      throw new Error('light warning must be accepted before flashing');
    }
    const timeline = lightTimeline(sequence, unitMs);
    if (!/[.-]/.test(sequence) || timeline.length === 0) {
      throw new Error('light sequence is empty');
    }

    this.stop();
    const generation = this.generation;
    for (const step of timeline) {
      if (generation !== this.generation) {
        return;
      }
      this.onChange(step.on, reducedIntensity);
      await this.delay(step.durationMs);
    }
    if (generation === this.generation) {
      this.onChange(false, reducedIntensity);
    }
  }

  stop(): void {
    this.generation += 1;
    if (this.timer !== undefined) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    this.finishDelay?.();
    this.finishDelay = undefined;
    this.onChange(false, false);
  }

  private delay(durationMs: number): Promise<void> {
    return new Promise((resolve) => {
      this.finishDelay = resolve;
      this.timer = setTimeout(() => {
        this.timer = undefined;
        this.finishDelay = undefined;
        resolve();
      }, durationMs);
    });
  }
}
