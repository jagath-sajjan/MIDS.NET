import type { SubmitEvent } from 'react';
import type { RoomStatus } from '../../net/room.ts';

type RoomComposerProps = {
  localNick: string;
  messageDraft: string;
  onDraft: (value: string) => void;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
  status: RoomStatus;
};

export function RoomComposer({
  localNick,
  messageDraft,
  onDraft,
  onSubmit,
  status,
}: RoomComposerProps) {
  return (
    <form className="room-message-form" onSubmit={onSubmit}>
      <label className="room-message-prompt" htmlFor="room-message-input">
        [{localNick}] &gt;
      </label>
      <input
        autoComplete="off"
        autoCapitalize="off"
        aria-label="enter a message to send as Morse"
        disabled={status !== 'ready'}
        id="room-message-input"
        maxLength={1024}
        onChange={(event) => {
          onDraft(event.currentTarget.value);
        }}
        placeholder={
          status === 'ready' ? 'enter a message to send as Morse' : 'waiting for key confirmation'
        }
        value={messageDraft}
      />
      <button disabled={status !== 'ready' || messageDraft.trim().length === 0} type="submit">
        SEND
      </button>
    </form>
  );
}
