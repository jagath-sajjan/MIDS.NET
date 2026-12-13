/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { useRef, useState, type SubmitEvent } from 'react';
import type { CodeId, InputMode } from '../../codecs/selection.ts';
import type { RoomStatus } from '../../net/room.ts';

type RoomComposerProps = {
  code: CodeId;
  inputMode: InputMode;
  keyValid: boolean;
  keyValue: string;
  localNick: string;
  onKeyChange: (value: string) => void;
  onSubmit: (plaintext: string) => void;
  onTapSubmit: () => void;
  status: RoomStatus;
  tapSequence: string;
};

export function RoomComposer({
  code,
  inputMode,
  keyValid,
  keyValue,
  localNick,
  onKeyChange,
  onSubmit,
  onTapSubmit,
  status,
  tapSequence,
}: RoomComposerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [hasDraft, setHasDraft] = useState(false);
  const keyed = code === 'caesar' || code === 'vigenere';

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (status !== 'ready') {
      return;
    }
    if (inputMode === 'tap') {
      onTapSubmit();
      return;
    }
    const input = inputRef.current;
    const plaintext = input?.value ?? '';
    if (input !== null) {
      input.value = '';
    }
    setHasDraft(false);
    onSubmit(plaintext);
  }

  return (
    <form className="room-message-form" onSubmit={submit}>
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
          autoCapitalize="off"
          autoComplete="off"
          aria-label={`enter a message to send as ${code}`}
          data-1p-ignore="true"
          data-lpignore="true"
          disabled={status !== 'ready'}
          id="room-message-input"
          maxLength={280}
          onInput={(event) => {
            setHasDraft(event.currentTarget.value.trim().length > 0);
          }}
          placeholder={
            status === 'ready' ? `type a message for ${code.toUpperCase()}` : 'waiting for link'
          }
          ref={inputRef}
          spellCheck={false}
          type="text"
        />
      )}
      {inputMode === 'type' && keyed ? (
        <div className="room-key-field">
          <label htmlFor="room-code-key">{code === 'caesar' ? 'SHIFT' : 'KEY'}</label>
          <input
            aria-describedby="room-key-note"
            autoCapitalize="off"
            autoComplete="off"
            data-1p-ignore="true"
            data-lpignore="true"
            disabled={status !== 'ready'}
            id="room-code-key"
            inputMode={code === 'caesar' ? 'numeric' : 'text'}
            maxLength={code === 'caesar' ? 2 : 32}
            onChange={(event) => {
              onKeyChange(event.currentTarget.value);
            }}
            placeholder={code === 'caesar' ? '1 to 25' : '3 to 32 letters'}
            spellCheck={false}
            type="text"
            value={keyValue}
          />
          <span id="room-key-note">SHARE THE KEY OUT OF BAND. IT IS NEVER SENT.</span>
        </div>
      ) : null}
      <button
        disabled={
          status !== 'ready' ||
          (inputMode === 'tap'
            ? tapSequence.trim().length === 0
            : !hasDraft || (keyed && !keyValid))
        }
        type="submit"
      >
        {inputMode === 'tap' ? 'TRANSMIT TAP' : 'TRANSMIT'}
      </button>
    </form>
  );
}
