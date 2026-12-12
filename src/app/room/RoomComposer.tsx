import type { SubmitEvent } from 'react';
import type { RoomStatus } from '../../net/room.ts';
import type { MessageChannel } from './types.ts';

type RoomComposerProps = {
  channel: MessageChannel;
  localNick: string;
  messageDraft: string;
  onDraft: (value: string) => void;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
  status: RoomStatus;
  tapSequence: string;
};

export function RoomComposer({
  channel,
  localNick,
  messageDraft,
  onDraft,
  onSubmit,
  status,
  tapSequence,
}: RoomComposerProps) {
  return (
    <form className="room-message-form" onSubmit={onSubmit}>
      <label className="room-message-prompt" htmlFor="room-message-input">
        [{localNick}] &gt;
      </label>
      {channel === 'tap' ? (
        <span
          className="room-tap-pending"
          aria-label={`${String(tapSequence.length)} Morse symbols ready`}
        >
          {tapSequence.trim() || 'tap key to compose'}
        </span>
      ) : (
        <input
          autoComplete="off"
          autoCapitalize="off"
          aria-label={
            channel === 'morse'
              ? 'enter a message to send as Morse'
              : `enter text to send via ${channel}`
          }
          disabled={status !== 'ready'}
          id="room-message-input"
          maxLength={1024}
          onChange={(event) => {
            onDraft(event.currentTarget.value);
          }}
          placeholder={
            status === 'ready'
              ? `type a message for ${channel.toUpperCase()}`
              : 'waiting for key confirmation'
          }
          value={messageDraft}
        />
      )}
      <button
        disabled={
          status !== 'ready' ||
          (channel === 'tap' ? tapSequence.trim().length === 0 : messageDraft.trim().length === 0)
        }
        type="submit"
      >
        {channel === 'tap' ? 'SEND TAP' : 'SEND'}
      </button>
    </form>
  );
}
