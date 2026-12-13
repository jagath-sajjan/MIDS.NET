/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { useEffect, useRef, useState } from 'react';

type LightStep = {
  on: boolean;
  duration: number;
};

const loopPauseMs = 900;

function buildSteps(sequence: string): LightStep[] {
  const matches = [...sequence.matchAll(/[.-]/g)];
  const steps: LightStep[] = [];
  matches.slice(0, 48).forEach((match, index) => {
    const mark = match[0];
    steps.push({ on: true, duration: mark === '.' ? 180 : 540 });
    steps.push({ on: false, duration: 180 });
    const next = matches[index + 1];
    if (next !== undefined) {
      const separator = sequence.slice(match.index + 1, next.index);
      if (separator.includes('/')) {
        steps.push({ on: false, duration: 540 });
      }
    }
  });
  return steps;
}

export function LightClip({ sequence, autoPlay }: { sequence: string; autoPlay: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [runToken, setRunToken] = useState(0);
  const [playing, setPlaying] = useState(false);
  const cancelRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    const canvas: HTMLCanvasElement | null = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (canvas === null || context === null || context === undefined) {
      return;
    }

    const draw = (on: boolean): void => {
      context.fillStyle = on ? '#ffffff' : '#000000';
      context.fillRect(0, 0, canvas.width, canvas.height);
    };

    const steps = buildSteps(sequence);
    let timer: number | undefined;
    const cancel = (): void => {
      if (timer !== undefined) {
        window.clearTimeout(timer);
        timer = undefined;
      }
      draw(false);
      setPlaying(false);
    };
    cancelRef.current = cancel;

    draw(false);
    setPlaying(false);
    const shouldPlay = steps.length > 0 && (runToken > 0 || autoPlay);
    if (!shouldPlay) {
      return;
    }

    let index = 0;
    setPlaying(true);
    const playNext = (): void => {
      const step = steps[index];
      if (step === undefined) {
        index = 0;
        timer = window.setTimeout(playNext, loopPauseMs);
        return;
      }
      draw(step.on);
      index += 1;
      timer = window.setTimeout(playNext, step.duration);
    };
    playNext();
    return () => {
      if (timer !== undefined) {
        window.clearTimeout(timer);
      }
    };
  }, [autoPlay, runToken, sequence]);

  return (
    <div className="room-light-message">
      <canvas
        aria-label={`Morse light flash for ${sequence}`}
        className="room-light-animation"
        height={120}
        ref={canvasRef}
        role="img"
        width={120}
      />
      <button
        aria-label={playing ? 'STOP' : 'REPLAY'}
        className="bracket-button room-light-replay"
        disabled={sequence.length === 0}
        onClick={() => {
          if (playing) {
            cancelRef.current();
            return;
          }
          setRunToken((token) => token + 1);
        }}
        type="button"
      >
        {playing ? 'STOP' : 'REPLAY'}
      </button>
    </div>
  );
}
