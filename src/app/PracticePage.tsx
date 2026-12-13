/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type SubmitEvent,
} from 'react';
import { dtg, ircLine, mil } from '../core/time.ts';
import { PROTOCOL_VERSION } from '../core/version.ts';
import { handleCommand, initialCommandState, rotateLocalKey } from '../commands/handlers.ts';
import { parseInput } from '../commands/parser.ts';
import { LightPresenter } from '../channels/light.ts';
import { TapKeyController } from '../channels/tap.ts';
import { VoicePresenter } from '../channels/voice.ts';
import { CheatSheet } from './CheatSheet.tsx';

type TranscriptLine = {
  id: number;
  at: Date;
  nick: string;
  text: string;
  kind: 'system' | 'message';
};

const maxScrollbackLines = 500;

export function PracticePage() {
  const [lines, setLines] = useState<TranscriptLine[]>(() => [
    {
      id: 0,
      at: new Date(),
      nick: 'SYSTEM',
      text: 'console ready. type a line to append local traffic.',
      kind: 'system',
    },
  ]);
  const [draft, setDraft] = useState('');
  const [clock, setClock] = useState(() => new Date());
  const [hasTraffic, setHasTraffic] = useState(false);
  const [commandState, setCommandState] = useState(initialCommandState);
  const [channelLocked, setChannelLocked] = useState(false);
  const [cheatSheetOpen, setCheatSheetOpen] = useState(false);
  const [sequence, setSequence] = useState('');
  const [tapHeld, setTapHeld] = useState(false);
  const [lightOptIn, setLightOptIn] = useState(false);
  const [reducedIntensity, setReducedIntensity] = useState(false);
  const [lightActive, setLightActive] = useState(false);
  const [lightRunning, setLightRunning] = useState(false);
  const [lightDimmed, setLightDimmed] = useState(false);
  const [lightNotice, setLightNotice] = useState('');
  const [voiceUnlocked, setVoiceUnlocked] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState('');
  const [tapKey] = useState(
    () =>
      new TapKeyController((symbol) => {
        setSequence((current) => `${current}${symbol}`.slice(-256));
      }),
  );
  const [lightPresenter] = useState(
    () =>
      new LightPresenter((on, dimmed) => {
        setLightActive(on);
        setLightDimmed(dimmed);
      }),
  );
  const [voicePresenter] = useState(() => new VoicePresenter());
  const nextId = useRef(1);
  const scrollback = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(new Date());
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const node = scrollback.current;
    if (node !== null) {
      node.scrollTop = node.scrollHeight;
    }
  }, [lines]);

  useEffect(() => {
    tapKey.setUnit(commandState.unit);
  }, [commandState.unit, tapKey]);

  useEffect(() => {
    if (commandState.closed) {
      return;
    }
    const isEditingText = (target: EventTarget | null): boolean =>
      target instanceof HTMLElement &&
      (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.code !== 'Space' || event.repeat || isEditingText(event.target)) {
        return;
      }
      event.preventDefault();
      tapKey.press();
      setTapHeld(true);
    };
    const onKeyUp = (event: KeyboardEvent): void => {
      if (event.code !== 'Space' || !tapKey.isPressed) {
        return;
      }
      event.preventDefault();
      tapKey.release();
      setTapHeld(false);
    };
    const onBlur = (): void => {
      tapKey.cancel();
      setTapHeld(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      tapKey.cancel();
    };
  }, [commandState.closed, tapKey]);

  useEffect(() => {
    if (!lightRunning) {
      return;
    }
    const stopOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        lightPresenter.stop();
        setLightNotice('flash stopped');
      }
    };
    window.addEventListener('keydown', stopOnEscape);
    return () => {
      window.removeEventListener('keydown', stopOnEscape);
    };
  }, [lightRunning, lightPresenter]);

  useEffect(
    () => () => {
      lightPresenter.stop();
      void voicePresenter.close();
    },
    [lightPresenter, voicePresenter],
  );

  function beginTap(event: ReactPointerEvent<HTMLButtonElement>): void {
    event.preventDefault();
    tapKey.press();
    setTapHeld(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function endTap(event: ReactPointerEvent<HTMLButtonElement>): void {
    event.preventDefault();
    tapKey.release();
    setTapHeld(false);
  }

  async function playLight(): Promise<void> {
    setLightNotice('');
    setLightRunning(true);
    try {
      await lightPresenter.play(sequence, commandState.unit, lightOptIn, reducedIntensity);
    } catch (error) {
      setLightNotice(error instanceof Error ? error.message : 'light presenter failed');
    } finally {
      setLightRunning(false);
    }
  }

  async function unlockVoice(): Promise<void> {
    setVoiceNotice('');
    try {
      await voicePresenter.unlock();
      setVoiceUnlocked(true);
      setVoiceNotice('audio context unlocked');
    } catch (error) {
      setVoiceUnlocked(false);
      setVoiceNotice(error instanceof Error ? error.message : 'audio is unavailable');
    }
  }

  function playVoice(): void {
    try {
      const schedule = voicePresenter.play(sequence, commandState.unit);
      setVoiceNotice(`${String(schedule.tones)} tones scheduled`);
    } catch (error) {
      setVoiceNotice(error instanceof Error ? error.message : 'voice presenter failed');
    }
  }

  function selectMode(mode: 'standard' | 'hardcore' | 'helper'): void {
    setCommandState((current) => ({ ...current, mode }));
    setCheatSheetOpen(mode === 'helper');
    appendLine('SYSTEM', `mode set: ${mode}`, 'system', new Date());
  }

  function toggleChannelLock(): void {
    const next = !channelLocked;
    setChannelLocked(next);
    appendLine(
      'SYSTEM',
      next ? 'local host lock armed' : 'local host lock released',
      'system',
      new Date(),
    );
  }

  function rotateKey(): void {
    const result = rotateLocalKey(commandState);
    setCommandState(result.state);
    appendLine('SYSTEM', result.output, 'system', new Date());
  }

  function appendLine(nick: string, text: string, kind: TranscriptLine['kind'], at: Date): void {
    const line: TranscriptLine = { id: nextId.current, at, nick, text, kind };
    nextId.current += 1;
    setLines((current) => [...current, line].slice(-maxScrollbackLines));
  }

  function submitLine(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (commandState.closed) {
      return;
    }

    const parsed = parseInput(draft);
    setDraft('');
    if (parsed.kind === 'empty') {
      return;
    }

    const at = new Date();
    setClock(at);
    if (parsed.kind === 'message') {
      appendLine(commandState.nick, parsed.text, 'message', at);
      setHasTraffic(true);
      return;
    }
    if (parsed.kind === 'error') {
      appendLine('SYSTEM', parsed.message, 'system', at);
      return;
    }

    const result = handleCommand(parsed, commandState, at);
    setCommandState(result.state);
    if (parsed.name === 'mode') {
      setCheatSheetOpen(result.state.mode === 'helper');
    }
    if (result.effect === 'clear') {
      setLines([]);
    }
    if (result.output.length > 0) {
      appendLine('SYSTEM', result.output, 'system', at);
    }
  }

  return (
    <main className="terminal-shell">
      <div className="practice-banner" role="note">
        <span>PRACTICE MODE</span>
        <span>LOCAL ONLY</span>
        <span>NO NETWORK</span>
      </div>
      <header className="terminal-header">
        <div className="brand-lockup">
          <span className="brand-sigil" aria-hidden="true">
            M
          </span>
          <div>
            <p className="brand-name">MIDS</p>
            <p className="brand-description">two stations / one link</p>
          </div>
        </div>
        <p className="header-classification">FIELD CONSOLE&nbsp; / &nbsp;01</p>
      </header>

      <section className="terminal-panel" aria-label="MIDS terminal">
        <header className="topic-bar">
          <div className="topic-heading">
            <span className="micro-label">TOPIC</span>
            <strong>mids://{commandState.channel}</strong>
          </div>
          <div className="topic-protocol">
            <span className="micro-label">PROTOCOL</span>
            <strong>V{String(PROTOCOL_VERSION)}</strong>
          </div>
        </header>

        <section className="traffic-region" aria-label="Terminal scrollback">
          <div className="traffic-heading">
            <span className="micro-label">SCROLLBACK</span>
            <span className="line-count">{String(lines.length).padStart(3, '0')} / 500</span>
          </div>
          <div className="scrollback" ref={scrollback}>
            <ol className="transcript" aria-live="polite" aria-relevant="additions">
              {lines.map((line) => (
                <li
                  className={
                    line.kind === 'system'
                      ? 'transcript-line transcript-line--system'
                      : 'transcript-line'
                  }
                  key={line.id}
                  aria-label={ircLine(line.nick, line.text, line.at)}
                >
                  <time className="line-time" dateTime={line.at.toISOString()}>
                    {mil(line.at)}
                  </time>
                  {line.kind === 'system' ? (
                    <span className="line-system">* SYSTEM</span>
                  ) : (
                    <span className="line-nick">&lt;{line.nick}&gt;</span>
                  )}
                  <span className="line-text">{line.text}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <form className="input-line" onSubmit={submitLine}>
          <label className="operator-prompt" htmlFor="terminal-input">
            [{commandState.nick}] &gt;
          </label>
          <input
            autoComplete="off"
            autoCapitalize="off"
            className="terminal-input"
            disabled={commandState.closed}
            id="terminal-input"
            maxLength={2048}
            onChange={(event) => {
              setDraft(event.currentTarget.value);
            }}
            placeholder="enter message"
            value={draft}
          />
          <button className="send-button" type="submit" aria-label="Send message">
            SEND <span aria-hidden="true">↵</span>
          </button>
        </form>

        <section className="presenter-panel" aria-label="Channel presenters">
          <div className="presenter-heading">
            <div>
              <span className="micro-label">CHANNEL / SIGNAL</span>
              <h2>presenters</h2>
            </div>
            <div className="signal-readout">
              <span className="micro-label">TAP SEQUENCE</span>
              <code>{sequence || '—'}</code>
            </div>
            <button
              className="utility-button"
              disabled={sequence.length === 0}
              onClick={() => {
                setSequence('');
              }}
              type="button"
            >
              CLEAR
            </button>
          </div>

          <div className="presenter-grid">
            <section className="presenter-card" aria-labelledby="tap-heading">
              <div className="presenter-card-heading">
                <span className="channel-index">01</span>
                <h3 id="tap-heading">tap key</h3>
              </div>
              <button
                aria-label="Tap and hold to enter a Morse mark"
                aria-pressed={tapHeld}
                className={tapHeld ? 'tap-button tap-button--held' : 'tap-button'}
                disabled={commandState.closed}
                onPointerCancel={endTap}
                onPointerDown={beginTap}
                onPointerLeave={(event) => {
                  if (tapKey.isPressed && event.buttons === 0) {
                    endTap(event);
                  }
                }}
                onPointerUp={endTap}
                type="button"
              >
                {tapHeld ? 'SIGNAL' : 'TAP'}
              </button>
              <p className="presenter-hint">HOLD SPACE OR BUTTON / SHORT DOT · LONG DASH</p>
            </section>

            <section
              className="presenter-card presenter-card--light"
              aria-labelledby="light-heading"
            >
              <div className="presenter-card-heading">
                <span className="channel-index">02</span>
                <h3 id="light-heading">light</h3>
              </div>
              <div
                aria-hidden="true"
                className={
                  lightActive
                    ? lightDimmed
                      ? 'light-stage light-stage--on light-stage--dim'
                      : 'light-stage light-stage--on'
                    : 'light-stage'
                }
              />
              <label className="safety-check">
                <input
                  checked={lightOptIn}
                  onChange={(event) => {
                    setLightOptIn(event.currentTarget.checked);
                  }}
                  type="checkbox"
                />
                <span>Flashing can trigger seizures. I understand and opt in.</span>
              </label>
              <label className="safety-check safety-check--secondary">
                <input
                  checked={reducedIntensity}
                  onChange={(event) => {
                    setReducedIntensity(event.currentTarget.checked);
                  }}
                  type="checkbox"
                />
                <span>Reduced intensity</span>
              </label>
              <button
                className="presenter-action"
                disabled={
                  sequence.length === 0 || !lightOptIn || lightRunning || commandState.closed
                }
                onClick={() => void playLight()}
                type="button"
              >
                {lightRunning ? 'FLASH ACTIVE · ESC TO STOP' : 'FLASH SEQUENCE'}
              </button>
              <p aria-live="polite" className="presenter-notice">
                {lightNotice || `MINIMUM UNIT ${String(Math.max(180, commandState.unit))} MS`}
              </p>
            </section>

            <section className="presenter-card" aria-labelledby="voice-heading">
              <div className="presenter-card-heading">
                <span className="channel-index">03</span>
                <h3 id="voice-heading">voice</h3>
              </div>
              <div className="voice-readout">
                <span className="micro-label">TONE</span>
                <strong>600 HZ / SINE</strong>
              </div>
              <div className="voice-actions">
                <button
                  className="utility-button"
                  disabled={voiceUnlocked || commandState.closed}
                  onClick={() => void unlockVoice()}
                  type="button"
                >
                  {voiceUnlocked ? 'AUDIO READY' : 'UNLOCK AUDIO'}
                </button>
                <button
                  className="presenter-action"
                  disabled={!voiceUnlocked || sequence.length === 0 || commandState.closed}
                  onClick={playVoice}
                  type="button"
                >
                  PLAY BEEPS
                </button>
              </div>
              <p aria-live="polite" className="presenter-notice">
                {voiceNotice || 'UNLOCK FROM A USER GESTURE'}
              </p>
            </section>
          </div>
        </section>

        <section className="control-panel" aria-labelledby="controls-heading">
          <header className="controls-header">
            <div>
              <span className="micro-label">ROOM CONTROLS</span>
              <h2 id="controls-heading">host station</h2>
            </div>
            <span className="control-scope">LOCAL / OFFLINE</span>
          </header>
          <div className="controls-grid">
            <div className="control-block">
              <span className="control-label">CHANNEL ADMISSION</span>
              <button
                aria-pressed={channelLocked}
                className={channelLocked ? 'lock-toggle lock-toggle--locked' : 'lock-toggle'}
                disabled={commandState.closed}
                onClick={toggleChannelLock}
                type="button"
              >
                <span className="lock-indicator" />
                {channelLocked ? 'LOCKED' : 'OPEN'}
              </button>
            </div>
            <div className="control-block control-block--mode">
              <span className="control-label">OPERATING MODE</span>
              <div className="mode-switch" role="group" aria-label="Operating mode">
                {(['standard', 'hardcore', 'helper'] as const).map((mode) => (
                  <button
                    aria-pressed={commandState.mode === mode}
                    className={
                      commandState.mode === mode
                        ? 'mode-button mode-button--selected'
                        : 'mode-button'
                    }
                    disabled={commandState.closed}
                    key={mode}
                    onClick={() => {
                      selectMode(mode);
                    }}
                    type="button"
                  >
                    {mode.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <div className="control-block">
              <span className="control-label">ROOM KEY</span>
              <strong className="key-state">
                {commandState.key.length === 0 ? 'NOT CONFIGURED' : 'SET · HIDDEN'}
              </strong>
              <button
                className="control-action"
                disabled={commandState.closed}
                onClick={rotateKey}
                type="button"
              >
                ROTATE LOCALLY
              </button>
            </div>
            <div className="control-block">
              <span className="control-label">REFERENCE</span>
              <strong className="key-state">
                {cheatSheetOpen ? 'CHEAT SHEET OPEN' : 'CHEAT SHEET CLOSED'}
              </strong>
              <button
                aria-expanded={cheatSheetOpen}
                className="control-action"
                disabled={commandState.closed || commandState.mode === 'hardcore'}
                onClick={() => {
                  setCheatSheetOpen(!cheatSheetOpen);
                }}
                type="button"
              >
                {cheatSheetOpen ? 'HIDE CHEAT SHEET' : 'OPEN CHEAT SHEET'}
              </button>
            </div>
          </div>
          <p className="controls-note">
            {channelLocked
              ? 'LOCAL HOST LOCK ARMED · NEW ADMISSIONS HELD'
              : 'LOCAL HOST · CHANNEL ADMISSIONS OPEN'}
          </p>
        </section>

        {cheatSheetOpen && (
          <CheatSheet
            onClose={() => {
              setCheatSheetOpen(false);
            }}
          />
        )}

        <footer className="status-strip" aria-label="Terminal status">
          <div className="status-cell status-cell--link">
            <span
              className={
                hasTraffic ? 'status-indicator status-indicator--active' : 'status-indicator'
              }
            />
            <span className="micro-label">LINK</span>
            <strong>{commandState.closed ? 'CLOSED' : hasTraffic ? 'LOCAL' : 'STANDBY'}</strong>
          </div>
          <div className="status-cell">
            <span className="micro-label">MODE</span>
            <strong>{commandState.mode.toUpperCase()}</strong>
          </div>
          <div className="status-cell status-cell--time">
            <span className="micro-label">DTG / UTC</span>
            <strong>{dtg(clock)}</strong>
          </div>
          <div className="status-cell status-cell--secure">
            <span className="micro-label">SESSION</span>
            <strong>
              {commandState.key.length === 0 ? 'KEY NOT CONFIGURED' : 'KEY CONFIGURED'}
            </strong>
          </div>
        </footer>
      </section>

      <footer className="terminal-footnote">
        <span>END OF LINE</span>
        <span>SCROLLBACK RETENTION&nbsp; / &nbsp;500</span>
      </footer>
      <nav className="terminal-legal-nav" aria-label="Legal and room links">
        <a href="/terms">TERMS</a>
        <a href="/privacy">PRIVACY</a>
        <a href="/about">ABOUT</a>
        <a href="/r">ROOM</a>
      </nav>
    </main>
  );
}
