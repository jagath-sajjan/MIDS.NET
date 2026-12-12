import type { SubmitEvent } from 'react';
import type { RoomStatus } from '../../net/room.ts';

type RoomJoinFormProps = {
  keyDraft: string;
  onKeyDraft: (value: string) => void;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
  status: RoomStatus;
};

export function RoomJoinForm({ keyDraft, onKeyDraft, onSubmit, status }: RoomJoinFormProps) {
  return (
    <form className="room-join-form" onSubmit={onSubmit}>
      <div className="room-join-copy">
        <span className="micro-label">CHANNEL ACCESS / TWO STATIONS</span>
        <h1>join room</h1>
        <p>
          Enter the 256 bit room key. The key stays in this page and is never displayed in the
          transcript.
        </p>
      </div>
      <label className="room-field">
        <span>ROOM KEY / HEX OR BASE64URL</span>
        <input
          autoComplete="off"
          autoCapitalize="off"
          aria-label="Room key"
          onChange={(event) => {
            onKeyDraft(event.currentTarget.value);
          }}
          spellCheck={false}
          type="password"
          value={keyDraft}
        />
      </label>
      <button className="room-join-button" disabled={status === 'connecting'} type="submit">
        {status === 'connecting' ? 'JOINING LINK…' : 'JOIN LINK'} <span aria-hidden="true">↵</span>
      </button>
    </form>
  );
}
