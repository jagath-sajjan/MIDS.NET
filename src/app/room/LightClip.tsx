import { useEffect, useRef, useState } from 'react';

export function LightSignalStrip({ sequence }: { sequence: string }) {
  const allMarks = Array.from(sequence.matchAll(/[.-]/g), ([mark]) => mark);
  const marks = allMarks.slice(0, 512);

  return (
    <span className="room-light-strip" role="img" aria-label={`Light Morse: ${sequence}`}>
      {marks.map((mark, index) => (
        <span className="room-light-unit" key={`${String(index)}-${mark}`}>
          {index > 0 && <span aria-hidden="true" className="room-light-interval" />}
          <span
            aria-hidden="true"
            className={mark === '.' ? 'room-light-dot' : 'room-light-dash'}
          />
        </span>
      ))}
      {allMarks.length > marks.length && <span className="room-light-truncated">…</span>}
    </span>
  );
}

export function LightSignalAnimation({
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
  const cancelRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    const canvas: HTMLCanvasElement | null = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (canvas === null || context === null || context === undefined) {
      return;
    }

    const matches = Array.from(sequence.matchAll(/[.-]/g));
    const steps: Array<{ kind: 'dot' | 'dash' | 'interval'; duration: number }> = [];
    matches.slice(0, 48).forEach((match, index) => {
      const mark = match[0];
      steps.push({ kind: mark === '.' ? 'dot' : 'dash', duration: mark === '.' ? 180 : 540 });
      const next = matches[index + 1];
      if (next !== undefined) {
        const separator = sequence.slice(match.index + 1, next.index);
        steps.push({ kind: 'interval', duration: separator.includes('/') ? 540 : 180 });
      }
    });

    const draw = (kind?: 'dot' | 'dash' | 'interval'): void => {
      const width = canvas.width;
      const height = canvas.height;
      context.fillStyle = '#050505';
      context.fillRect(0, 0, width, height);
      if (kind === 'dot') {
        context.fillStyle = reducedIntensity ? '#bdbdbd' : '#ffffff';
        context.fillRect(0, 0, width, height);
      } else if (kind === 'dash') {
        context.fillStyle = '#000000';
        context.fillRect(0, 0, width, height);
        context.strokeStyle = '#ffffff';
        context.lineWidth = 3;
        context.strokeRect(2, 2, width - 4, height - 4);
      } else if (kind === 'interval') {
        context.fillStyle = reducedIntensity ? '#8a2222' : '#ed3434';
        context.fillRect(0, 0, width, height);
      }
    };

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
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
        }, 700);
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
  }, [autoPlay, enabled, reducedIntensity, runToken, sequence]);

  return (
    <div className="room-light-player">
      <canvas
        aria-label={`Client-side Morse light clip. White dot, black dash, red interval. ${sequence}`}
        className="room-light-animation"
        height={96}
        ref={canvasRef}
        role="img"
        width={640}
      />
      <div className="room-light-player-actions">
        <button
          className="utility-button"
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
          {!enabled ? 'OPT IN TO PLAY' : playing ? 'STOP CLIP' : 'REPLAY CLIP'}
        </button>
        <span className="room-light-legend" aria-hidden="true">
          <i className="room-light-dot" /> DOT
          <i className="room-light-dash" /> DASH
          <i className="room-light-interval" /> INTERVAL
        </span>
      </div>
    </div>
  );
}
