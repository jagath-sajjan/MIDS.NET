import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { dtg, ircLine, mil } from '../core/time.ts';

type TranscriptLine = {
  id: number;
  at: Date;
  nick: string;
  text: string;
  kind: 'system' | 'message';
};

const maxScrollbackLines = 500;

export function App() {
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
  const nextId = useRef(1);
  const scrollback = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = scrollback.current;
    if (node !== null) {
      node.scrollTop = node.scrollHeight;
    }
  }, [lines]);

  function submitLine(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (draft.trim().length === 0) {
      return;
    }

    const at = new Date();
    const line: TranscriptLine = {
      id: nextId.current,
      at,
      nick: 'ALPHA-1',
      text: draft,
      kind: 'message',
    };
    nextId.current += 1;
    setLines((current) => [...current, line].slice(-maxScrollbackLines));
    setDraft('');
    setClock(at);
    setHasTraffic(true);
  }

  return (
    <main className="terminal-shell">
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
            <strong>mids://local-console</strong>
          </div>
          <div className="topic-protocol">
            <span className="micro-label">PROTOCOL</span>
            <strong>V1</strong>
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
            [ALPHA-1] &gt;
          </label>
          <input
            autoComplete="off"
            autoCapitalize="off"
            className="terminal-input"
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

        <footer className="status-strip" aria-label="Terminal status">
          <div className="status-cell status-cell--link">
            <span
              className={
                hasTraffic ? 'status-indicator status-indicator--active' : 'status-indicator'
              }
            />
            <span className="micro-label">LINK</span>
            <strong>{hasTraffic ? 'LOCAL' : 'STANDBY'}</strong>
          </div>
          <div className="status-cell">
            <span className="micro-label">MODE</span>
            <strong>LOCAL</strong>
          </div>
          <div className="status-cell status-cell--time">
            <span className="micro-label">DTG / UTC</span>
            <strong>{dtg(clock)}</strong>
          </div>
          <div className="status-cell status-cell--secure">
            <span className="micro-label">SESSION</span>
            <strong>ENCRYPTED LINK PENDING</strong>
          </div>
        </footer>
      </section>

      <footer className="terminal-footnote">
        <span>END OF LINE</span>
        <span>SCROLLBACK RETENTION&nbsp; / &nbsp;500</span>
      </footer>
    </main>
  );
}
