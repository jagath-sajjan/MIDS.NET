/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { useState } from 'react';
import { codeRequiresKey, decodeForCode } from '../../codecs/selection.ts';
import { mil } from '../../core/time.ts';
import { sanitizeMessageText } from '../../protocol/text.ts';
import { LightClip } from './LightClip.tsx';
import type { MessageEntry } from './types.ts';

type MessageRowProps = {
  autoPlayLight: boolean;
  entry: MessageEntry;
  lightOptIn: boolean;
  onVoiceReplay: (payload: string) => void;
  reducedIntensity: boolean;
  voiceUnlocked: boolean;
};

export function MessageRow({
  autoPlayLight,
  entry,
  lightOptIn,
  onVoiceReplay,
  reducedIntensity,
  voiceUnlocked,
}: MessageRowProps) {
  const [revealed, setRevealed] = useState<string | null>(null);
  const [decipherError, setDecipherError] = useState('');
  const keyed = codeRequiresKey(entry.code);
  const stamp = mil(entry.at);
  const signal = entry.code === 'morse' ? entry.payload : '';

  function toggleDecipher(): void {
    if (revealed !== null) {
      setRevealed(null);
      setDecipherError('');
      return;
    }
    if (keyed) {
      return;
    }
    try {
      const decoded = decodeForCode(entry.payload, entry.code, '');
      const text = sanitizeMessageText(decoded);
      setRevealed(text);
      setDecipherError('');
    } catch {
      setRevealed(null);
      setDecipherError('DECIPHER FAILED');
    }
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
      <span className="room-entry-action">
        <button
          aria-expanded={revealed !== null}
          aria-label={
            revealed !== null
              ? `hide deciphered message from ${entry.sender} at ${stamp}`
              : `decipher message from ${entry.sender} at ${stamp}`
          }
          className="bracket-button"
          disabled={keyed}
          onClick={toggleDecipher}
          type="button"
        >
          {revealed !== null ? 'HIDE' : 'DECIPHER'}
        </button>
      </span>
      {revealed !== null ? (
        <div className="room-decipher-result">
          <span className="room-decipher-label">DECIPHERED / LOCAL ONLY</span>
          <span className="room-decipher-text">{revealed}</span>
          {keyed ? (
            <span className="room-decipher-note">
              NO CHECK ON THIS CODE. WRONG KEY GIVES NOISE.
            </span>
          ) : null}
        </div>
      ) : null}
      {decipherError.length > 0 ? (
        <div className="room-decipher-result room-decipher-result--warning" role="status">
          <span className="room-decipher-label">LOCAL ONLY</span>
          <span className="room-decipher-text">-!- {decipherError}</span>
        </div>
      ) : null}
    </article>
  );
}
