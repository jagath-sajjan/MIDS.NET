import type { SubmitEvent } from 'react';
import type { RoomStatus } from '../../net/room.ts';

type RoomJoinFormProps = {
  keyDraft: string;
  keyNotice: string;
  keyVisible: boolean;
  onCopy: () => void;
  onGenerate: () => void;
  onKeyDraft: (value: string) => void;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
  onToggleVisible: () => void;
  status: RoomStatus;
};

export function RoomJoinForm({
  keyDraft,
  keyNotice,
  keyVisible,
  onCopy,
  onGenerate,
  onKeyDraft,
  onSubmit,
  onToggleVisible,
  status,
}: RoomJoinFormProps) {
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
          type={keyVisible ? 'text' : 'password'}
          value={keyDraft}
        />
      </label>
      <div className="room-key-actions">
        <button
          className="utility-button"
          disabled={status === 'connecting'}
          onClick={onGenerate}
          type="button"
        >
          GENERATE ROOM KEY
        </button>
        <button
          className="utility-button"
          disabled={keyDraft.length === 0}
          onClick={onToggleVisible}
          type="button"
        >
          {keyVisible ? 'HIDE KEY' : 'SHOW KEY'}
        </button>
        <button
          className="utility-button"
          disabled={keyDraft.length === 0}
          onClick={onCopy}
          type="button"
        >
          COPY KEY
        </button>
      </div>
      <p aria-live="polite" className="room-key-notice">
        {keyNotice || 'Use the same key on both stations. It is not stored.'}
      </p>
      <button className="room-join-button" disabled={status === 'connecting'} type="submit">
        {status === 'connecting' ? 'JOINING LINK…' : 'JOIN LINK'} <span aria-hidden="true">↵</span>
      </button>
    </form>
  );
}
