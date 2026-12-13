/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { supportsAsIsToggle } from '../../codecs/input.ts';
import { isValidPayload } from '../../codecs/payload.ts';
import type { CodeId, InputMode } from '../../codecs/selection.ts';
import type { RoomStatus } from '../../net/room.ts';

type RoomComposerProps = {
  code: CodeId;
  inputMode: InputMode;
  keyValid: boolean;
  localNick: string;
  onSubmit: (text: string, sendAsIs: boolean) => void;
  onTapSubmit: () => void;
  status: RoomStatus;
  tapSequence: string;
};

export function RoomComposer({
  code,
  inputMode,
  keyValid,
  localNick,
  onSubmit,
  onTapSubmit,
  status,
  tapSequence,
}: RoomComposerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [hasDraft, setHasDraft] = useState(false);
  const [sendAsIs, setSendAsIs] = useState(false);
  const [asIsReady, setAsIsReady] = useState(false);
  const keyed = code === 'caesar' || code === 'vigenere';
  const asIsAvailable = supportsAsIsToggle(code);

  useEffect(() => {
    const value = inputMode === 'type' ? (inputRef.current?.value ?? '') : '';
    const draft = value.trim();
    setSendAsIs(false);
    setHasDraft(draft.length > 0);
    setAsIsReady(isValidPayload(code, draft.toUpperCase()));
  }, [code, inputMode]);

  function updateDraft(value: string): void {
    const draft = value.trim();
    setHasDraft(draft.length > 0);
    setAsIsReady(isValidPayload(code, draft.toUpperCase()));
  }

  function toggleAsIs(): void {
    const next = !sendAsIs;
    if (next) {
      const value = inputRef.current?.value ?? '';
      setAsIsReady(isValidPayload(code, value.trim().toUpperCase()));
    }
    setSendAsIs(next);
  }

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
    const text = input?.value ?? '';
    if (input !== null) {
      input.value = '';
    }
    setHasDraft(false);
    setAsIsReady(false);
    onSubmit(text, sendAsIs && asIsAvailable);
  }

  const asIsActive = sendAsIs && asIsAvailable;
  const keyBlocked = keyed && !asIsActive;

  return (
    <form className="room-message-form" onSubmit={submit}>
      <label className="room-message-prompt" htmlFor="room-message-input">
        [{localNick}] &gt;
      </label>
      {inputMode === 'tap' ? (
        <span
          className="room-tap-pending"
          aria-label={`${String(tapSequence.length)} ${
            code === 'bin' ? 'binary bits' : 'Morse symbols'
          } ready`}
        >
          {tapSequence.trim() || 'tap key to compose'}
        </span>
      ) : (
        <input
          autoCapitalize="off"
          autoComplete="off"
          aria-label={
            asIsActive
              ? `enter a coded ${code} payload to send as is`
              : `enter a message to send as ${code}`
          }
          data-1p-ignore="true"
          data-lpignore="true"
          disabled={status !== 'ready'}
          id="room-message-input"
          maxLength={280}
          onInput={(event) => {
            updateDraft(event.currentTarget.value);
          }}
          placeholder={
            status !== 'ready'
              ? 'waiting for link'
              : asIsActive
                ? `type coded ${code.toUpperCase()} payload`
                : `type a message for ${code.toUpperCase()}`
          }
          ref={inputRef}
          spellCheck={false}
          type="text"
        />
      )}
      {inputMode === 'type' && asIsAvailable ? (
        <button
          aria-label="AS IS"
          aria-pressed={asIsActive}
          className="bracket-button room-as-is-toggle"
          disabled={status !== 'ready'}
          onClick={toggleAsIs}
          type="button"
        >
          AS IS
        </button>
      ) : null}
      <button
        disabled={
          status !== 'ready' ||
          (inputMode === 'tap'
            ? tapSequence.trim().length === 0
            : !hasDraft || (keyBlocked && !keyValid) || (asIsActive && !asIsReady))
        }
        type="submit"
      >
        {inputMode === 'tap' ? 'TRANSMIT TAP' : 'TRANSMIT'}
      </button>
    </form>
  );
}
