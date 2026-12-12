import type { RefObject } from 'react';
import { mil } from '../../core/time.ts';
import { LightSignalAnimation, LightSignalStrip } from './LightClip.tsx';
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
          <strong>{entry.kind === 'system' ? 'SYSTEM' : entry.sender}</strong>
          <span className="room-entry-channel">
            {entry.kind === 'system' ? 'SYS' : entry.channel.toUpperCase()}
          </span>
          <span className="room-decoded">
            {entry.kind === 'system' ? `* ${entry.decoded}` : entry.decoded}
          </span>
          {entry.kind === 'message' && entry.channel === 'light' ? (
            <div className="room-light-message">
              <span className="room-light-caption">
                LIGHT CLIP / WHITE DOT · BLACK DASH · RED INTERVAL
              </span>
              <LightSignalAnimation
                autoPlay={entry.id === lastLightEntryId}
                enabled={lightOptIn}
                reducedIntensity={reducedIntensity}
                sequence={entry.morse}
              />
              <LightSignalStrip sequence={entry.morse} />
              <code>{entry.morse}</code>
            </div>
          ) : (
            entry.morse.length > 0 && <code className="room-entry-encoded">{entry.morse}</code>
          )}
        </article>
      ))}
      {entries.length === 0 && <p className="room-empty">AWAITING STATION 2 / NO TRAFFIC</p>}
    </div>
  );
}
