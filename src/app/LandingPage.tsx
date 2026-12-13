/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { useRef, useState, type SubmitEvent } from 'react';
import { deriveSession } from '../core/crypto/session.ts';
import { formatNetLink, parseNetLink } from '../net/link.ts';
import { setHostIntent } from '../net/role.ts';
import { useServiceStatus } from './useServiceStatus.ts';

type JoinTone = 'idle' | 'ok' | 'error';

export function LandingPage() {
  const serviceStatus = useServiceStatus();
  const serviceReady = serviceStatus.checked && !serviceStatus.halt;
  const [joinDraft, setJoinDraft] = useState('');
  const [joinNotice, setJoinNotice] = useState('');
  const [joinTone, setJoinTone] = useState<JoinTone>('idle');
  const [busy, setBusy] = useState(false);
  const pastedRef = useRef(false);

  async function establishNet(): Promise<void> {
    if (busy) {
      return;
    }
    if (!serviceReady) {
      setJoinNotice(
        serviceStatus.halt
          ? serviceStatus.message || 'SERVICE SUSPENDED'
          : 'CHECKING SERVICE STATUS',
      );
      setJoinTone('error');
      return;
    }
    setBusy(true);
    setJoinNotice('');
    setJoinTone('idle');
    try {
      const secret = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(32)));
      await deriveSession(secret);
      setHostIntent();
      window.location.assign(formatNetLink(secret, window.location.origin));
    } catch {
      setJoinNotice('SERVICE SUSPENDED / UNABLE TO ESTABLISH');
      setJoinTone('error');
      setBusy(false);
    }
  }

  function joinNet(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!serviceReady) {
      setJoinNotice(
        serviceStatus.halt
          ? serviceStatus.message || 'SERVICE SUSPENDED'
          : 'CHECKING SERVICE STATUS',
      );
      setJoinTone('error');
      return;
    }
    try {
      const link = parseNetLink(joinDraft);
      setJoinNotice('LINK OK / OPENING NET');
      setJoinTone('ok');
      window.location.assign(`/r#${link.secretText}`);
    } catch {
      setJoinNotice('LINK INVALID');
      setJoinTone('error');
    }
  }

  function validatePaste(value: string): void {
    if (value.trim().length === 0) {
      return;
    }
    try {
      parseNetLink(value);
      setJoinNotice('LINK READY / PRESS ENTER');
      setJoinTone('ok');
    } catch {
      setJoinNotice('LINK INVALID');
      setJoinTone('error');
    }
  }

  return (
    <main className="landing-shell">
      <header className="landing-top-strip">
        <span>E2E</span>
        <nav aria-label="Legal">
          <a href="/terms">TERMS</a>
        </nav>
      </header>
      {serviceStatus.halt && (
        <p aria-live="assertive" className="landing-service-halt" role="alert">
          SERVICE SUSPENDED{serviceStatus.message.length > 0 ? ` / ${serviceStatus.message}` : ''}
        </p>
      )}

      <section className="landing-hero" aria-labelledby="landing-title">
        <div className="landing-wordmark-row">
          <div>
            <h1 id="landing-title">MIDS</h1>
          </div>
          <p className="landing-tagline">two stations. one channel.</p>
        </div>

        <div className="landing-grid">
          <section className="landing-panel" aria-labelledby="landing-start-heading">
            <span className="landing-label" id="landing-start-heading">
              START A NET
            </span>
            <button
              className="button-primary"
              disabled={busy || !serviceReady}
              onClick={() => {
                void establishNet();
              }}
              type="button"
            >
              {busy
                ? 'ESTABLISHING…'
                : serviceStatus.checked && serviceStatus.halt
                  ? 'SERVICE SUSPENDED'
                  : serviceReady
                    ? 'ESTABLISH NET'
                    : 'CHECKING STATUS'}
            </button>
            <form className="landing-join" onSubmit={joinNet}>
              <label className="landing-label" htmlFor="join-net-input">
                JOIN NET / PASTE LINK
              </label>
              <div className="landing-join-row">
                <input
                  autoCapitalize="off"
                  autoComplete="off"
                  data-1p-ignore="true"
                  data-allow-paste="true"
                  data-lpignore="true"
                  enterKeyHint="go"
                  id="join-net-input"
                  onChange={(event) => {
                    setJoinDraft(event.currentTarget.value);
                    if (pastedRef.current) {
                      pastedRef.current = false;
                      return;
                    }
                    setJoinNotice('');
                    setJoinTone('idle');
                  }}
                  onPaste={(event) => {
                    pastedRef.current = true;
                    validatePaste(event.clipboardData.getData('text'));
                  }}
                  placeholder="https://mids.jagath.work/r#…"
                  spellCheck={false}
                  type="text"
                  value={joinDraft}
                />
                <button className="button-outline" disabled={!serviceReady} type="submit">
                  JOIN NET
                </button>
              </div>
              <p aria-live="polite" className="landing-notice" data-tone={joinTone}>
                {joinNotice || 'One link, two stations. Nothing else to configure.'}
              </p>
            </form>
          </section>

          <section className="landing-panel" aria-labelledby="landing-how-heading">
            <span className="landing-label" id="landing-how-heading">
              HOW IT WORKS
            </span>
            <ol className="landing-how">
              <li>
                <span>01</span>
                <p>Establish a net.</p>
              </li>
              <li>
                <span>02</span>
                <p>Send the link to the other station over a channel you already trust.</p>
              </li>
              <li>
                <span>03</span>
                <p>Transmit code. Messages are sealed before they leave the browser.</p>
              </li>
            </ol>
          </section>
        </div>

        <section className="landing-codes" aria-label="Supported codes">
          <span className="landing-label">CODES</span>
          <p>MORSE / NATO / BIN / HEX / CAESAR / ATBASH / VIGENERE / TEXT / LIGHT / VOICE</p>
        </section>

        <section className="landing-accept" aria-label="Acceptable use notice">
          <strong>ACCEPTABLE USE</strong>
          <p>
            No unlawful, harassing, or emergency traffic. MIDS is provided as is, without a delivery
            guarantee. Read the <a href="/terms">terms</a>.
          </p>
        </section>
      </section>

      <footer className="site-footer">
        <span>© 2026 MIDS ~ Jagath</span>
        <nav aria-label="Footer">
          <a href="/terms">TERMS</a>
          <a href="/privacy">PRIVACY</a>
          <a href="/about">ABOUT</a>
          <a href="/brand">BRAND</a>
          <a href="/abuse">ABUSE</a>
          <a href="/practice">PRACTICE</a>
        </nav>
      </footer>
    </main>
  );
}
