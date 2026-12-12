/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import type { SubmitEvent } from 'react';
import type { CodeId, InputMode } from '../../codecs/selection.ts';
import type { RoomStatus } from '../../net/room.ts';

type RoomComposerProps = {
  code: CodeId;
  inputMode: InputMode;
  localNick: string;
  messageDraft: string;
  onDraft: (value: string) => void;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
  status: RoomStatus;
  tapSequence: string;
};

export function RoomComposer({
  code,
  inputMode,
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
      {inputMode === 'tap' ? (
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
          aria-label={`enter a message to send as ${code}`}
          disabled={status !== 'ready'}
          id="room-message-input"
          maxLength={280}
          onChange={(event) => {
            onDraft(event.currentTarget.value);
          }}
          placeholder={
            status === 'ready' ? `type a message for ${code.toUpperCase()}` : 'waiting for link'
          }
          spellCheck={false}
          value={messageDraft}
        />
      )}
      <button
        disabled={
          status !== 'ready' ||
          (inputMode === 'tap' ? tapSequence.trim().length === 0 : messageDraft.trim().length === 0)
        }
        type="submit"
      >
        {inputMode === 'tap' ? 'SEND TAP' : 'SEND'}
      </button>
    </form>
  );
}
