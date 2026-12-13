/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { useEffect, useRef, useState } from 'react';

type LightStep = {
  kind: 'dot' | 'dash' | 'interval';
  duration: number;
};

type LightToken = {
  kind: 'dot' | 'dash' | 'letter' | 'word';
};

const maximumMarks = 512;

function buildSteps(sequence: string): LightStep[] {
  const matches = [...sequence.matchAll(/[.-]/g)];
  const steps: LightStep[] = [];
  matches.slice(0, 48).forEach((match, index) => {
    const mark = match[0];
    steps.push({ kind: mark === '.' ? 'dot' : 'dash', duration: mark === '.' ? 180 : 540 });
    const next = matches[index + 1];
    if (next !== undefined) {
      const separator = sequence.slice(match.index + 1, next.index);
      steps.push({ kind: 'interval', duration: separator.includes('/') ? 540 : 180 });
    }
  });
  return steps;
}

function buildTokens(sequence: string): LightToken[] {
  const matches = [...sequence.matchAll(/[.-]/g)].slice(0, maximumMarks);
  const tokens: LightToken[] = [];
  matches.forEach((match, index) => {
    const previous = matches[index - 1];
    if (previous !== undefined) {
      const separator = sequence.slice(previous.index + 1, match.index);
      tokens.push({ kind: separator.includes('/') ? 'word' : 'letter' });
    }
    tokens.push({ kind: match[0] === '.' ? 'dot' : 'dash' });
  });
  return tokens;
}

export function LightClip({
  sequence,
  enabled,
  autoPlay,
  reducedIntensity,
}: {
  sequence: string;
  enabled: boolean;
  autoPlay: boolean;
  reducedIntensity: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [runToken, setRunToken] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const cancelRef = useRef<() => void>(() => undefined);
  const tokens = buildTokens(sequence);
  const truncated = [...sequence.matchAll(/[.-]/g)].length > maximumMarks;

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (): void => {
      setReducedMotion(media.matches);
    };
    media.addEventListener('change', onChange);
    return () => {
      media.removeEventListener('change', onChange);
    };
  }, []);

  useEffect(() => {
    const canvas: HTMLCanvasElement | null = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (canvas === null || context === null || context === undefined) {
      return;
    }

    const draw = (kind?: 'dot' | 'dash' | 'interval'): void => {
      const width = canvas.width;
      const height = canvas.height;
      context.fillStyle = '#000000';
      context.fillRect(0, 0, width, height);
      const mark = reducedIntensity ? '#a8a8a8' : '#ffffff';
      if (kind === 'dot') {
        context.fillStyle = mark;
        context.beginPath();
        context.arc(width / 2, height / 2, width * 0.14, 0, Math.PI * 2);
        context.fill();
      } else if (kind === 'dash') {
        context.fillStyle = mark;
        context.fillRect(width * 0.25, height * 0.44, width * 0.5, height * 0.12);
      } else if (kind === 'interval') {
        context.fillStyle = '#444444';
        context.fillRect(0, 0, width, height);
      }
    };

    const steps = buildSteps(sequence);
    let timer: number | undefined;
    const cancel = (): void => {
      if (timer !== undefined) {
        window.clearTimeout(timer);
        timer = undefined;
      }
      draw();
      setPlaying(false);
    };
    cancelRef.current = cancel;

    draw();
    setPlaying(false);
    const shouldAutoplay = autoPlay && !reducedMotion;
    const shouldPlay = enabled && steps.length > 0 && (runToken > 0 || shouldAutoplay);
    if (!shouldPlay) {
      return;
    }

    let index = 0;
    setPlaying(true);
    const playNext = (): void => {
      const step = steps[index];
      if (step === undefined) {
        timer = window.setTimeout(() => {
          draw();
          setPlaying(false);
        }, 600);
        return;
      }
      draw(step.kind);
      index += 1;
      timer = window.setTimeout(playNext, step.duration);
    };
    playNext();
    return () => {
      if (timer !== undefined) {
        window.clearTimeout(timer);
      }
    };
  }, [autoPlay, enabled, reducedIntensity, reducedMotion, runToken, sequence]);

  return (
    <div className="room-light-message">
      <span aria-label={`Light symbols: ${sequence}`} className="room-light-glyphs" role="img">
        {tokens.map((token, index) => (
          <span
            aria-hidden="true"
            className={
              token.kind === 'dot'
                ? 'room-light-dot'
                : token.kind === 'dash'
                  ? 'room-light-dash'
                  : token.kind === 'word'
                    ? 'room-light-interval room-light-word-gap'
                    : 'room-light-interval'
            }
            key={`${String(index)}-${token.kind}`}
          />
        ))}
        {truncated && (
          <span aria-hidden="true" className="room-light-truncated">
            …
          </span>
        )}
      </span>
      <canvas
        aria-label={`Morse light clip for ${sequence}`}
        className="room-light-animation"
        height={96}
        ref={canvasRef}
        role="img"
        width={96}
      />
      <button
        aria-label={playing ? 'stop light clip' : 'replay light clip'}
        className="bracket-button room-light-replay"
        disabled={!enabled || sequence.length === 0}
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
