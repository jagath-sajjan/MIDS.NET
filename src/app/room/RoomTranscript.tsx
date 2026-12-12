import type { RefObject } from 'react';
import { mil } from '../../core/time.ts';
import { LightSignalAnimation, LightSignalStrip } from './LightClip.tsx';
import type { TranscriptEntry } from './types.ts';

type RoomTranscriptProps = {
  entries: TranscriptEntry[];
  lastLightEntryId: number | undefined;
  lightOptIn: boolean;
  reducedIntensity: boolean;
  topic: string;
  transcriptRef: RefObject<HTMLDivElement | null>;
};

export function RoomTranscript({
  entries,
  lastLightEntryId,
  lightOptIn,
  reducedIntensity,
  topic,
  transcriptRef,
}: RoomTranscriptProps) {
  return (
    <div className="room-transcript-wrap">
      <div className="room-transcript-heading">
        <span className="micro-label">MORSE TRAFFIC</span>
        <span className="room-topic-id">{topic}</span>
      </div>
      <div className="room-transcript" ref={transcriptRef}>
        {entries.map((entry) => (
          <article className={`room-entry room-entry--${entry.kind}`} key={entry.id}>
            <time dateTime={entry.at.toISOString()}>{mil(entry.at)}</time>
            <strong>{entry.sender}</strong>
            <span className="room-entry-channel">{entry.channel.toUpperCase()}</span>
            <span className="room-decoded">{entry.decoded}</span>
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
              <code>{entry.morse}</code>
            )}
          </article>
        ))}
        {entries.length === 0 && <p className="room-empty">Waiting for a confirmed station.</p>}
      </div>
    </div>
  );
}
