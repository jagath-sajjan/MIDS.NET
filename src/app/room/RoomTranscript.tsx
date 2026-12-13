/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import type { RefObject } from 'react';
import { mil } from '../../core/time.ts';
import { MessageRow } from './MessageRow.tsx';
import type { TranscriptEntry } from './types.ts';

type RoomTranscriptProps = {
  decipherEnabled: boolean;
  entries: TranscriptEntry[];
  lastLightEntryId: number | undefined;
  lightOptIn: boolean;
  onVoiceReplay: (payload: string) => void;
  reducedIntensity: boolean;
  transcriptRef: RefObject<HTMLDivElement | null>;
  voiceUnlocked: boolean;
};

export function RoomTranscript({
  decipherEnabled,
  entries,
  lastLightEntryId,
  lightOptIn,
  onVoiceReplay,
  reducedIntensity,
  transcriptRef,
  voiceUnlocked,
}: RoomTranscriptProps) {
  return (
    <div
      aria-live="polite"
      aria-relevant="additions"
      className="room-transcript"
      ref={transcriptRef}
      role="log"
    >
      {entries.map((entry) =>
        entry.kind === 'message' ? (
          <MessageRow
            autoPlayLight={entry.id === lastLightEntryId}
            decipherEnabled={decipherEnabled}
            entry={entry}
            key={entry.id}
            lightOptIn={lightOptIn}
            onVoiceReplay={onVoiceReplay}
            reducedIntensity={reducedIntensity}
            voiceUnlocked={voiceUnlocked}
          />
        ) : (
          <article className={`room-entry room-entry--${entry.kind}`} key={entry.id}>
            <time dateTime={entry.at.toISOString()}>{mil(entry.at)}</time>
            <strong>SYSTEM</strong>
            <span className="room-entry-channel">SYS</span>
            <span className="room-entry-notice">
              {entry.kind === 'system' ? `* ${entry.notice}` : `-!- ${entry.notice}`}
            </span>
          </article>
        ),
      )}
      {entries.length === 0 && <p className="room-empty">AWAITING STATION 2 / NO TRAFFIC</p>}
    </div>
  );
}
