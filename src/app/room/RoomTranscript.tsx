/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import type { RefObject } from 'react';
import { mil } from '../../core/time.ts';
import { LightClip } from './LightClip.tsx';
import type { TranscriptEntry } from './types.ts';

type RoomTranscriptProps = {
  entries: TranscriptEntry[];
  lastLightEntryId: number | undefined;
  lightOptIn: boolean;
  reducedIntensity: boolean;
  transcriptRef: RefObject<HTMLDivElement | null>;
};

export function RoomTranscript({
  entries,
  lastLightEntryId,
  lightOptIn,
  reducedIntensity,
  transcriptRef,
}: RoomTranscriptProps) {
  return (
    <div
      aria-live="polite"
      aria-relevant="additions"
      className="room-transcript"
      ref={transcriptRef}
      role="log"
    >
      {entries.map((entry) => (
        <article className={`room-entry room-entry--${entry.kind}`} key={entry.id}>
          <time dateTime={entry.at.toISOString()}>{mil(entry.at)}</time>
          <strong>{entry.kind === 'message' ? entry.sender : 'SYSTEM'}</strong>
          <span className="room-entry-channel">
            {entry.kind === 'message' ? entry.code.toUpperCase() : 'SYS'}
          </span>
          <span className="room-decoded">
            {entry.kind === 'system'
              ? `* ${entry.decoded}`
              : entry.kind === 'warning'
                ? `-!- ${entry.decoded}`
                : entry.decoded}
          </span>
          {entry.kind === 'message' && entry.output === 'light' ? (
            <LightClip
              autoPlay={entry.id === lastLightEntryId}
              enabled={lightOptIn}
              reducedIntensity={reducedIntensity}
              sequence={entry.signal}
            />
          ) : null}
          {entry.encoded.length > 0 && <code className="room-entry-encoded">{entry.encoded}</code>}
        </article>
      ))}
      {entries.length === 0 && <p className="room-empty">AWAITING STATION 2 / NO TRAFFIC</p>}
    </div>
  );
}
