/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { useEffect, useRef, useState } from 'react';
import { codeRequiresKey, decodeForCode, normalizeKey } from '../../codecs/selection.ts';
import { mil } from '../../core/time.ts';
import { sanitizeMessageText } from '../../protocol/text.ts';
import { LightClip } from './LightClip.tsx';
import type { MessageEntry } from './types.ts';

const decipherAutoHideMs = 30_000;

type DecipherView =
  | { state: 'closed' }
  | { state: 'prompt' }
  | { state: 'revealed'; text: string }
  | { state: 'error'; message: string };

type MessageRowProps = {
  autoPlayLight: boolean;
  decipherEnabled: boolean;
  entry: MessageEntry;
  lightOptIn: boolean;
  onVoiceReplay: (payload: string) => void;
  reducedIntensity: boolean;
  voiceUnlocked: boolean;
};

function keyIsValid(code: MessageEntry['code'], key: string): boolean {
  try {
    normalizeKey(code, key);
    return true;
  } catch {
    return false;
  }
}

function decodeLocally(entry: MessageEntry, key: string): DecipherView {
  let decoded: string;
  try {
    decoded = decodeForCode(entry.payload, entry.code, key);
  } catch {
    return { state: 'error', message: 'DECIPHER FAILED' };
  }
  try {
    return { state: 'revealed', text: sanitizeMessageText(decoded) };
  } catch {
    return { state: 'error', message: 'DECODED CONTENT BLOCKED' };
  }
}

export function MessageRow({
  autoPlayLight,
  decipherEnabled,
  entry,
  lightOptIn,
  onVoiceReplay,
  reducedIntensity,
  voiceUnlocked,
}: MessageRowProps) {
  const [view, setView] = useState<DecipherView>({ state: 'closed' });
  const [keyDraft, setKeyDraft] = useState('');
  const toggleRef = useRef<HTMLButtonElement>(null);
  const keyInputRef = useRef<HTMLInputElement>(null);
  const keyed = codeRequiresKey(entry.code);
  const stamp = mil(entry.at);
  const signal = entry.code === 'morse' ? entry.payload : '';
  const expanded = view.state !== 'closed';
  const inputId = `decipher-key-${String(entry.id)}`;
  const panelId = `decipher-panel-${String(entry.id)}`;
  const keyReady = keyIsValid(entry.code, keyDraft);

  useEffect(() => {
    if (view.state === 'prompt') {
      keyInputRef.current?.focus();
    }
  }, [view.state]);

  useEffect(() => {
    if (!decipherEnabled) {
      setView({ state: 'closed' });
      setKeyDraft('');
    }
  }, [decipherEnabled]);

  useEffect(() => {
    if (view.state !== 'revealed' && view.state !== 'error') {
      return;
    }
    const timer = window.setTimeout(() => {
      setView({ state: 'closed' });
    }, decipherAutoHideMs);
    function hideOnVisibilityChange(): void {
      if (document.visibilityState === 'hidden') {
        setView({ state: 'closed' });
      }
    }
    document.addEventListener('visibilitychange', hideOnVisibilityChange);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', hideOnVisibilityChange);
    };
  }, [view.state]);

  function closeDecipher(): void {
    setKeyDraft('');
    setView({ state: 'closed' });
    toggleRef.current?.focus();
  }

  function toggleDecipher(): void {
    if (expanded) {
      closeDecipher();
      return;
    }
    setKeyDraft('');
    if (keyed) {
      setView({ state: 'prompt' });
      return;
    }
    setView(decodeLocally(entry, ''));
  }

  function applyKey(): void {
    if (!keyReady) {
      return;
    }
    const normalized = normalizeKey(entry.code, keyDraft);
    setView(decodeLocally(entry, normalized));
    setKeyDraft('');
    toggleRef.current?.focus();
  }

  return (
    <article className="room-entry room-entry--message">
      <time dateTime={entry.at.toISOString()}>{stamp}</time>
      <strong>{entry.sender}</strong>
      <span className="room-entry-channel">{entry.code.toUpperCase()}</span>
      <div className="room-payload-cell">
        <code className="room-payload">{entry.payload}</code>
        {entry.output === 'light' && entry.code === 'morse' ? (
          <LightClip
            autoPlay={autoPlayLight}
            enabled={lightOptIn}
            reducedIntensity={reducedIntensity}
            sequence={signal}
          />
        ) : null}
        {entry.output === 'voice' && entry.code === 'morse' ? (
          <div className="room-voice-message">
            <span className="micro-label">TONE</span>
            <strong>600 HZ / SINE</strong>
            <button
              aria-label={`replay voice tones from ${entry.sender} at ${stamp}`}
              className="bracket-button"
              disabled={!voiceUnlocked || signal.length === 0}
              onClick={() => {
                onVoiceReplay(signal);
              }}
              type="button"
            >
              REPLAY
            </button>
          </div>
        ) : null}
      </div>
      {decipherEnabled ? (
        <span className="room-entry-action">
          <button
            aria-controls={panelId}
            aria-expanded={expanded}
            aria-label={
              expanded
                ? `hide deciphered message from ${entry.sender} at ${stamp}`
                : `decipher message from ${entry.sender} at ${stamp}`
            }
            className="bracket-button"
            onClick={toggleDecipher}
            ref={toggleRef}
            type="button"
          >
            {expanded ? 'HIDE' : 'DECIPHER'}
          </button>
        </span>
      ) : null}
      {decipherEnabled && view.state === 'prompt' ? (
        <form
          className="room-decipher-prompt"
          id={panelId}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              closeDecipher();
            }
          }}
          onSubmit={(event) => {
            event.preventDefault();
            applyKey();
          }}
        >
          <label htmlFor={inputId}>{entry.code === 'caesar' ? 'SHIFT' : 'KEY'}</label>
          <input
            autoCapitalize="off"
            autoComplete="off"
            data-1p-ignore="true"
            data-lpignore="true"
            id={inputId}
            inputMode={entry.code === 'caesar' ? 'numeric' : 'text'}
            maxLength={entry.code === 'caesar' ? 2 : 32}
            onChange={(event) => {
              setKeyDraft(event.currentTarget.value);
            }}
            placeholder={entry.code === 'caesar' ? '1 to 25' : '3 to 32 letters'}
            ref={keyInputRef}
            spellCheck={false}
            type="text"
            value={keyDraft}
          />
          <button className="bracket-button" disabled={!keyReady} type="submit">
            APPLY
          </button>
          <button className="bracket-button" onClick={closeDecipher} type="button">
            CANCEL
          </button>
          <span className="room-decipher-note">NO CHECK ON THIS CODE. WRONG KEY GIVES NOISE.</span>
        </form>
      ) : null}
      {decipherEnabled && view.state === 'revealed' ? (
        <div className="room-decipher-result" id={panelId} role="status">
          <span className="room-decipher-label">DECIPHERED / LOCAL ONLY</span>
          <span className="room-decipher-text">{view.text}</span>
          {keyed ? (
            <span className="room-decipher-note">
              NO CHECK ON THIS CODE. WRONG KEY GIVES NOISE.
            </span>
          ) : null}
        </div>
      ) : null}
      {decipherEnabled && view.state === 'error' ? (
        <div
          className="room-decipher-result room-decipher-result--warning"
          id={panelId}
          role="status"
        >
          <span className="room-decipher-label">LOCAL ONLY</span>
          <span className="room-decipher-text">-!- {view.message}</span>
        </div>
      ) : null}
    </article>
  );
}
