import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type SubmitEvent,
} from 'react';
import { bytesToHex } from '../core/crypto/hex.ts';
import { deriveSession } from '../core/crypto/session.ts';
import { TapKeyController } from '../channels/tap.ts';
import { VoicePresenter } from '../channels/voice.ts';
import { morse } from '../codecs/morse.ts';
import { createEnvelopeChannel } from '../protocol/envelope.ts';
import type { ProtocolPayload } from '../protocol/schema.ts';
import { Room, type RoomStatus } from '../net/room.ts';
import { createTransport } from '../net/transport.ts';
import { RoomComposer } from './room/RoomComposer.tsx';
import { RoomJoinForm } from './room/RoomJoinForm.tsx';
import { RoomTranscript } from './room/RoomTranscript.tsx';
import { decodeRoomKey, statusText } from './room/roomStatus.ts';
import type { TranscriptEntry } from './room/types.ts';

type MessageChannel = 'morse' | 'tap' | 'light' | 'voice';

type PresenterPreferences = {
  lightOptIn: boolean;
  reducedIntensity: boolean;
  voiceUnlocked: boolean;
};

const maximumEntries = 500;

export function NetConsolePage() {
  const requestedRoom = new URLSearchParams(window.location.search).get('room') ?? 'link';
  const roomLabel = /^[a-z0-9_-]{1,48}$/i.test(requestedRoom) ? requestedRoom : 'link';
  const [keyDraft, setKeyDraft] = useState('');
  const [keyVisible, setKeyVisible] = useState(false);
  const [keyNotice, setKeyNotice] = useState('');
  const [messageDraft, setMessageDraft] = useState('');
  const [channel, setChannel] = useState<MessageChannel>('morse');
  const [tapSequence, setTapSequence] = useState('');
  const [tapHeld, setTapHeld] = useState(false);
  const [lightOptIn, setLightOptIn] = useState(false);
  const [reducedIntensity, setReducedIntensity] = useState(false);
  const [presenterNotice, setPresenterNotice] = useState('');
  const [voiceUnlocked, setVoiceUnlocked] = useState(false);
  const presenterPreferences = useRef<PresenterPreferences>({
    lightOptIn: false,
    reducedIntensity: false,
    voiceUnlocked: false,
  });
  const [status, setStatus] = useState<RoomStatus>('offline');
  const [error, setError] = useState('');
  const [joined, setJoined] = useState(false);
  const [topic, setTopic] = useState('');
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const [localNick, setLocalNick] = useState('ALPHA-1');
  const roomRef = useRef<Room | null>(null);
  const envelopeRef = useRef<ReturnType<typeof createEnvelopeChannel> | null>(null);
  const [tapKey] = useState(
    () =>
      new TapKeyController((symbol) => {
        setTapSequence((current) => `${current}${symbol}`.slice(-256));
      }),
  );
  const [voicePresenter] = useState(() => new VoicePresenter());
  const nextId = useRef(0);
  const transcriptRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = transcriptRef.current;
    if (node !== null) {
      node.scrollTop = node.scrollHeight;
    }
  }, [entries]);

  useEffect(
    () => () => {
      const room = roomRef.current;
      if (room !== null) {
        void room.disconnect();
      }
      tapKey.cancel();
      void voicePresenter.close();
    },
    [tapKey, voicePresenter],
  );

  useEffect(() => {
    if (!joined || channel !== 'tap') {
      tapKey.cancel();
      setTapHeld(false);
      return;
    }
    const isEditingText = (target: EventTarget | null): boolean =>
      target instanceof HTMLElement &&
      (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.code !== 'Space' || event.repeat || isEditingText(event.target)) {
        return;
      }
      event.preventDefault();
      tapKey.press();
      setTapHeld(true);
    };
    const onKeyUp = (event: KeyboardEvent): void => {
      if (event.code !== 'Space' || !tapKey.isPressed) {
        return;
      }
      event.preventDefault();
      tapKey.release();
      setTapHeld(false);
    };
    const onBlur = (): void => {
      tapKey.cancel();
      setTapHeld(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      tapKey.cancel();
    };
  }, [channel, joined, tapKey]);

  function appendEntry(entry: Omit<TranscriptEntry, 'id' | 'at'>): void {
    const item: TranscriptEntry = { ...entry, id: nextId.current, at: new Date() };
    nextId.current += 1;
    setEntries((current) => [...current, item].slice(-maximumEntries));
  }

  function generateRoomKey(): void {
    const bytes = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(32)));
    setKeyDraft(bytesToHex(bytes));
    setKeyVisible(true);
    setKeyNotice('NEW ROOM KEY GENERATED · COPY IT TO THE OTHER STATION');
    setError('');
  }

  async function copyRoomKey(): Promise<void> {
    if (keyDraft.length === 0) {
      setKeyNotice('GENERATE OR ENTER A KEY FIRST');
      return;
    }
    try {
      await navigator.clipboard.writeText(keyDraft);
      setKeyNotice('ROOM KEY COPIED · SHARE IT SECURELY');
    } catch {
      setKeyVisible(true);
      setKeyNotice('CLIPBOARD UNAVAILABLE · SELECT AND COPY THE KEY');
    }
  }

  async function announceChannel(nextChannel: MessageChannel): Promise<void> {
    const room = roomRef.current;
    const envelope = envelopeRef.current;
    if (room === null || envelope === null || status !== 'ready') {
      return;
    }
    try {
      await room.send(await envelope.encode({ type: 'mode', channel: nextChannel }));
      setError('');
    } catch (modeError) {
      setError(modeError instanceof Error ? modeError.message : 'unable to sync room mode');
    }
  }

  function selectChannel(nextChannel: MessageChannel): void {
    if (channel === nextChannel || status !== 'ready') {
      return;
    }
    tapKey.cancel();
    setTapHeld(false);
    setChannel(nextChannel);
    setPresenterNotice('');
    appendEntry({
      sender: localNick,
      decoded: `ROOM MODE → ${nextChannel.toUpperCase()}`,
      morse: '',
      channel: nextChannel,
      kind: 'system',
    });
    void announceChannel(nextChannel);
  }

  async function joinRoom(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (roomRef.current !== null || joined) {
      return;
    }

    setStatus('connecting');
    setError('');
    try {
      const secret = decodeRoomKey(keyDraft);
      const session = await deriveSession(secret);
      const roomTopic = `${session.topic}:${roomLabel}`;
      const e2e = import.meta.env.MODE === 'e2e';
      const supabaseUrlValue: unknown = import.meta.env.VITE_SUPABASE_URL;
      const apiKeyValue: unknown = import.meta.env.VITE_SUPABASE_ANON_KEY;
      const supabaseUrl = typeof supabaseUrlValue === 'string' ? supabaseUrlValue : '';
      const apiKey = typeof apiKeyValue === 'string' ? apiKeyValue : '';
      if (!e2e && (supabaseUrl.length === 0 || apiKey.length === 0)) {
        throw new Error('Supabase connection settings are not configured');
      }
      const transport = createTransport({
        topic: roomTopic,
        supabaseUrl: supabaseUrl || 'https://e2e.invalid',
        apiKey: apiKey || 'e2e-only-placeholder',
      });
      const room = new Room({ topic: roomTopic, secret, transport });
      const envelope = createEnvelopeChannel(roomTopic, session.key);
      envelopeRef.current = envelope;
      roomRef.current = room;
      setTopic(roomTopic);
      setLocalNick(`STATION-${room.senderId.slice(0, 4).toUpperCase()}`);
      room.onStatus((nextStatus) => {
        setStatus(nextStatus);
      });
      room.onMessage((wire, senderId) => {
        void envelope
          .decode(wire)
          .then((payload: ProtocolPayload) => {
            if (payload.type === 'mode') {
              tapKey.cancel();
              setTapHeld(false);
              setChannel(payload.channel);
              appendEntry({
                sender: `STATION-${senderId.slice(0, 4).toUpperCase()}`,
                decoded: `ROOM MODE → ${payload.channel.toUpperCase()}`,
                morse: '',
                channel: payload.channel,
                kind: 'system',
              });
              return;
            }
            if (payload.type !== 'msg') {
              return;
            }
            const receivedChannel = payload.channel ?? 'morse';
            try {
              const decoded = morse.decode(payload.text);
              appendEntry({
                sender: `STATION-${senderId.slice(0, 4).toUpperCase()}`,
                decoded,
                morse: payload.text,
                channel: receivedChannel,
                kind: 'message',
              });
              const preferences = presenterPreferences.current;
              if (receivedChannel === 'light') {
                setPresenterNotice(
                  preferences.lightOptIn
                    ? 'LIGHT MESSAGE INBOUND · INLINE CLIP'
                    : 'LIGHT MESSAGE INBOUND · OPT IN TO PLAY THE CLIP',
                );
              }
              if (receivedChannel === 'voice' && preferences.voiceUnlocked) {
                try {
                  voicePresenter.play(payload.text, 180);
                  setPresenterNotice('INCOMING VOICE MESSAGE · 600 HZ TONES');
                } catch (presenterError) {
                  setPresenterNotice(
                    presenterError instanceof Error
                      ? presenterError.message
                      : 'VOICE PLAYBACK FAILED',
                  );
                }
              } else if (receivedChannel === 'voice') {
                setPresenterNotice('VOICE MESSAGE RECEIVED · UNLOCK AUDIO TO PLAY');
              }
            } catch {
              appendEntry({
                sender: 'SYSTEM',
                decoded: 'received unsupported Morse payload',
                morse: payload.text,
                channel: receivedChannel,
                kind: 'system',
              });
            }
          })
          .catch(() => {
            appendEntry({
              sender: 'SYSTEM',
              decoded: 'received invalid encrypted message',
              morse: '',
              channel: 'morse',
              kind: 'system',
            });
          });
      });
      setJoined(true);
      setKeyDraft('');
      await room.connect();
    } catch (joinError) {
      const room = roomRef.current;
      roomRef.current = null;
      envelopeRef.current = null;
      setJoined(false);
      setStatus('error');
      setError(joinError instanceof Error ? joinError.message : 'unable to join room');
      if (room !== null) {
        await room.disconnect();
      }
    }
  }

  function beginTap(event: ReactPointerEvent<HTMLButtonElement>): void {
    event.preventDefault();
    if (status !== 'ready') {
      return;
    }
    tapKey.press();
    setTapHeld(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function endTap(event: ReactPointerEvent<HTMLButtonElement>): void {
    event.preventDefault();
    if (tapKey.isPressed) {
      tapKey.release();
    }
    setTapHeld(false);
  }

  function addTapGap(word: boolean): void {
    setTapSequence((current) => {
      const sequence = current.trimEnd();
      if (sequence.length === 0) {
        return current;
      }
      return `${sequence}${word ? ' / ' : ' '}`;
    });
  }

  async function unlockVoice(): Promise<void> {
    setPresenterNotice('');
    try {
      await voicePresenter.unlock();
      presenterPreferences.current.voiceUnlocked = true;
      setVoiceUnlocked(true);
      setPresenterNotice('AUDIO READY · INCOMING VOICE MESSAGES WILL PLAY');
    } catch (unlockError) {
      presenterPreferences.current.voiceUnlocked = false;
      setVoiceUnlocked(false);
      setPresenterNotice(unlockError instanceof Error ? unlockError.message : 'AUDIO UNAVAILABLE');
    }
  }

  async function sendMessage(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const room = roomRef.current;
    const envelope = envelopeRef.current;
    if (room === null || envelope === null || status !== 'ready') {
      return;
    }

    try {
      const encoded = channel === 'tap' ? tapSequence.trim() : morse.encode(messageDraft.trim());
      if (encoded.length === 0) {
        return;
      }
      const text = morse.decode(encoded);
      const wire = await envelope.encode({ type: 'msg', text: encoded, channel });
      await room.send(wire);
      appendEntry({
        sender: localNick,
        decoded: text.toUpperCase(),
        morse: encoded,
        channel,
        kind: 'message',
      });
      setMessageDraft('');
      setTapSequence('');
      setError('');
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'unable to send message');
    }
  }

  const statusClass = `room-status room-status--${status.replace('-', '')}`;
  const lastLightEntryId = entries.reduce<number | undefined>(
    (latest, entry) => (entry.kind === 'message' && entry.channel === 'light' ? entry.id : latest),
    undefined,
  );

  return (
    <main className="room-shell">
      <header className="room-header">
        <a className="legal-brand" href="/" aria-label="MIDS home">
          MIDS<span> / </span>ROOM LINK
        </a>
        <a className="room-exit-link" href="/terms">
          TERMS
        </a>
      </header>

      <section className="room-panel" aria-label="Room terminal">
        <header className="room-topic-bar">
          <div>
            <span className="micro-label">LINK</span>
            <strong>mids://{roomLabel}</strong>
          </div>
          <span className={statusClass} role="status">
            {statusText(status)}
          </span>
        </header>

        {!joined && (
          <RoomJoinForm
            keyDraft={keyDraft}
            keyNotice={keyNotice}
            keyVisible={keyVisible}
            onCopy={() => {
              void copyRoomKey();
            }}
            onGenerate={generateRoomKey}
            onKeyDraft={(value) => {
              setKeyDraft(value);
              setKeyNotice('');
            }}
            onSubmit={(event) => {
              void joinRoom(event);
            }}
            onToggleVisible={() => {
              setKeyVisible(!keyVisible);
            }}
            status={status}
          />
        )}

        {joined && (
          <>
            <RoomTranscript
              entries={entries}
              lastLightEntryId={lastLightEntryId}
              lightOptIn={lightOptIn}
              reducedIntensity={reducedIntensity}
              topic={topic}
              transcriptRef={transcriptRef}
            />
            <section className="room-channel-controls" aria-label="Transmission mode">
              <div className="room-channel-heading">
                <div>
                  <span className="micro-label">ROOM-WIDE MODE / SYNCED</span>
                  <strong>{channel.toUpperCase()}</strong>
                </div>
                <div
                  className="room-channel-switch"
                  role="group"
                  aria-label="Choose transmission mode"
                >
                  {(['morse', 'tap', 'light', 'voice'] as const).map((mode) => (
                    <button
                      aria-pressed={channel === mode}
                      className={
                        channel === mode
                          ? 'room-mode-button room-mode-button--active'
                          : 'room-mode-button'
                      }
                      disabled={status !== 'ready'}
                      key={mode}
                      onClick={() => {
                        selectChannel(mode);
                      }}
                      type="button"
                    >
                      {mode.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              {channel === 'morse' && (
                <p className="room-channel-note">
                  Type normally. Messages are encoded as Morse before they leave this station.
                </p>
              )}

              {channel === 'tap' && (
                <div className="room-tap-controls">
                  <p className="room-channel-note">
                    Hold the key briefly for a dot, longer for a dash. Add a letter gap between
                    characters; use word gap between words. Spacebar also works.
                  </p>
                  <div className="room-tap-readout" aria-live="polite">
                    <span className="micro-label">TAP SEQUENCE</span>
                    <code>{tapSequence || '—'}</code>
                  </div>
                  <div className="room-tap-actions">
                    <button
                      aria-label="Tap key (hold for dot or dash)"
                      aria-pressed={tapHeld}
                      className={tapHeld ? 'room-tap-key room-tap-key--held' : 'room-tap-key'}
                      disabled={status !== 'ready'}
                      onPointerCancel={endTap}
                      onPointerDown={beginTap}
                      onPointerLeave={(event) => {
                        if (
                          tapKey.isPressed &&
                          !event.currentTarget.hasPointerCapture(event.pointerId)
                        ) {
                          endTap(event);
                        }
                      }}
                      onPointerUp={endTap}
                      type="button"
                    >
                      HOLD TO TAP
                    </button>
                    <button
                      className="utility-button"
                      disabled={status !== 'ready'}
                      onClick={() => {
                        addTapGap(false);
                      }}
                      type="button"
                    >
                      LETTER GAP
                    </button>
                    <button
                      className="utility-button"
                      disabled={status !== 'ready'}
                      onClick={() => {
                        addTapGap(true);
                      }}
                      type="button"
                    >
                      WORD GAP
                    </button>
                    <button
                      className="utility-button"
                      onClick={() => {
                        setTapSequence('');
                      }}
                      type="button"
                    >
                      CLEAR
                    </button>
                  </div>
                </div>
              )}

              {channel === 'light' && (
                <div className="room-presenter-controls">
                  <div className="room-presenter-options">
                    <p className="room-channel-note">
                      Every LIGHT message is rendered inline as a client-side clip: white for a dot,
                      black for a dash, red for the interval between them.
                    </p>
                    <label className="safety-check">
                      <input
                        checked={lightOptIn}
                        onChange={(event) => {
                          const accepted = event.currentTarget.checked;
                          presenterPreferences.current.lightOptIn = accepted;
                          setLightOptIn(accepted);
                        }}
                        type="checkbox"
                      />
                      <span>
                        Flashing can trigger seizures. I understand and opt in to animated light
                        clips.
                      </span>
                    </label>
                    <label className="safety-check safety-check--secondary">
                      <input
                        checked={reducedIntensity}
                        onChange={(event) => {
                          const reduced = event.currentTarget.checked;
                          presenterPreferences.current.reducedIntensity = reduced;
                          setReducedIntensity(reduced);
                        }}
                        type="checkbox"
                      />
                      <span>Reduced intensity</span>
                    </label>
                  </div>
                  <p aria-live="polite" className="room-channel-note">
                    {presenterNotice ||
                      'Clips animate only after opt-in and stay inside the transcript.'}
                  </p>
                </div>
              )}

              {channel === 'voice' && (
                <div className="room-presenter-controls">
                  <div className="voice-readout">
                    <span className="micro-label">TONE</span>
                    <strong>600 HZ / SINE</strong>
                  </div>
                  <button
                    className="utility-button"
                    disabled={voiceUnlocked}
                    onClick={() => void unlockVoice()}
                    type="button"
                  >
                    {voiceUnlocked ? 'AUDIO READY' : 'UNLOCK AUDIO'}
                  </button>
                  <p aria-live="polite" className="room-channel-note">
                    {presenterNotice ||
                      'Unlock audio with a click; incoming VOICE messages play as Morse tones.'}
                  </p>
                </div>
              )}
            </section>
            <RoomComposer
              channel={channel}
              localNick={localNick}
              messageDraft={messageDraft}
              onDraft={(value) => {
                setMessageDraft(value);
              }}
              onSubmit={(event) => {
                void sendMessage(event);
              }}
              status={status}
              tapSequence={tapSequence}
            />
          </>
        )}
        {error.length > 0 && (
          <p className="room-error" role="alert">
            {error}
          </p>
        )}
      </section>
      <footer className="room-footer">
        <span>KEY CONFIRMATION / AES GCM ENVELOPE</span>
        <a href="/privacy">PRIVACY</a>
      </footer>
    </main>
  );
}
