import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type SubmitEvent,
} from 'react';
import { TapKeyController } from '../channels/tap.ts';
import { VoicePresenter } from '../channels/voice.ts';
import { morse } from '../codecs/morse.ts';
import { deriveSession } from '../core/crypto/session.ts';
import { dtg } from '../core/time.ts';
import { PROTOCOL_VERSION } from '../core/version.ts';
import { createEnvelopeChannel } from '../protocol/envelope.ts';
import type { ProtocolPayload } from '../protocol/schema.ts';
import { dropNetLink, formatNetLink, netId, readNetLink, type NetLink } from '../net/link.ts';
import { clearHostIntent, readHostIntent } from '../net/role.ts';
import { Room, type RoomStatus } from '../net/room.ts';
import { createTransport } from '../net/transport.ts';
import { RoomComposer } from './room/RoomComposer.tsx';
import { RoomTranscript } from './room/RoomTranscript.tsx';
import { statusText } from './room/roomStatus.ts';
import type { TranscriptEntry } from './room/types.ts';
import { useViewportHeight } from './useViewportHeight.ts';

type MessageChannel = 'morse' | 'tap' | 'light' | 'voice';
type MobileTab = 'log' | 'signal' | 'ctrl';

type PresenterPreferences = {
  lightOptIn: boolean;
  reducedIntensity: boolean;
  voiceUnlocked: boolean;
};

const maximumEntries = 500;

function callsign(order: 1 | 2 | undefined): string {
  return order === 2 ? 'BRAVO-2' : 'ALPHA-1';
}

function peerCallsign(order: 1 | 2 | undefined): string {
  return order === 1 ? 'BRAVO-2' : 'ALPHA-1';
}

export function NetConsolePage() {
  const [initialLink] = useState<NetLink | null>(() => {
    try {
      return readNetLink(window.location);
    } catch {
      return null;
    }
  });
  const [messageDraft, setMessageDraft] = useState('');
  const [channel, setChannel] = useState<MessageChannel>('morse');
  const [tapSequence, setTapSequence] = useState('');
  const [tapHeld, setTapHeld] = useState(false);
  const [lightOptIn, setLightOptIn] = useState(false);
  const [reducedIntensity, setReducedIntensity] = useState(true);
  const [presenterNotice, setPresenterNotice] = useState('');
  const [voiceUnlocked, setVoiceUnlocked] = useState(false);
  const [isHost] = useState(readHostIntent);
  const [copied, setCopied] = useState(false);
  const presenterPreferences = useRef<PresenterPreferences>({
    lightOptIn: false,
    reducedIntensity: true,
    voiceUnlocked: false,
  });
  const [status, setStatus] = useState<RoomStatus>('offline');
  const [error, setError] = useState('');
  const [topic, setTopic] = useState('');
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const [mobileTab, setMobileTab] = useState<MobileTab>('log');
  const [clock, setClock] = useState(() => new Date());
  const [lastActivity, setLastActivity] = useState(() => Date.now());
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
  const shareInputRef = useRef<HTMLInputElement>(null);
  const copyTimer = useRef<number | undefined>(undefined);

  useViewportHeight();

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(new Date());
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);

  useEffect(
    () => () => {
      if (copyTimer.current !== undefined) {
        window.clearTimeout(copyTimer.current);
      }
    },
    [],
  );

  useEffect(() => {
    const node = transcriptRef.current;
    if (node !== null) {
      node.scrollTop = node.scrollHeight;
    }
  }, [entries]);

  useEffect(() => {
    clearHostIntent();
    if (initialLink === null) {
      setStatus('error');
      setError('LINK INVALID');
      return;
    }
    const link = initialLink;
    const lifecycle = { active: true };
    dropNetLink(window.history);

    function appendEntry(entry: Omit<TranscriptEntry, 'id' | 'at'>): void {
      const item: TranscriptEntry = { ...entry, id: nextId.current, at: new Date() };
      nextId.current += 1;
      setEntries((current) => [...current, item].slice(-maximumEntries));
    }

    async function connect(): Promise<void> {
      try {
        const session = await deriveSession(link.secret);
        if (!lifecycle.active) {
          return;
        }
        const e2e = import.meta.env.MODE === 'e2e';
        const supabaseUrlValue: unknown = import.meta.env.VITE_SUPABASE_URL;
        const apiKeyValue: unknown = import.meta.env.VITE_SUPABASE_ANON_KEY;
        const supabaseUrl = typeof supabaseUrlValue === 'string' ? supabaseUrlValue : '';
        const apiKey = typeof apiKeyValue === 'string' ? apiKeyValue : '';
        if (!e2e && (supabaseUrl.length === 0 || apiKey.length === 0)) {
          throw new Error('SERVICE SUSPENDED');
        }
        const transport = createTransport({
          topic: session.topic,
          supabaseUrl: supabaseUrl || 'https://e2e.invalid',
          apiKey: apiKey || 'e2e-only-placeholder',
        });
        const room = new Room({ topic: session.topic, secret: link.secret, transport });
        const envelope = createEnvelopeChannel(session.topic, session.key);
        roomRef.current = room;
        envelopeRef.current = envelope;
        setTopic(session.topic);
        room.onStatus((nextStatus) => {
          if (lifecycle.active) {
            setStatus(nextStatus);
          }
        });
        room.onMessage((wire) => {
          const peer = peerCallsign(room.stationOrder);
          void envelope
            .decode(wire)
            .then((payload: ProtocolPayload) => {
              if (!lifecycle.active) {
                return;
              }
              setLastActivity(Date.now());
              if (payload.type === 'mode') {
                tapKey.cancel();
                setTapHeld(false);
                setChannel(payload.channel);
                appendEntry({
                  sender: peer,
                  decoded: `NET MODE → ${payload.channel.toUpperCase()}`,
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
                  sender: peer,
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
              if (!lifecycle.active) {
                return;
              }
              appendEntry({
                sender: 'SYSTEM',
                decoded: 'received invalid encrypted message',
                morse: '',
                channel: 'morse',
                kind: 'system',
              });
            });
        });
        await room.connect();
        if (roomRef.current !== room) {
          await room.disconnect();
        }
      } catch (connectError) {
        if (!lifecycle.active) {
          return;
        }
        setStatus('error');
        setError(connectError instanceof Error ? connectError.message : 'LINK INVALID');
      }
    }

    void connect();

    return () => {
      lifecycle.active = false;
      const room = roomRef.current;
      roomRef.current = null;
      envelopeRef.current = null;
      if (room !== null) {
        void room.disconnect();
      }
      tapKey.cancel();
      void voicePresenter.close();
    };
  }, [initialLink, tapKey, voicePresenter]);

  useEffect(() => {
    if (status !== 'ready' || channel !== 'tap') {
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
  }, [channel, status, tapKey]);

  function appendEntry(entry: Omit<TranscriptEntry, 'id' | 'at'>): void {
    const item: TranscriptEntry = { ...entry, id: nextId.current, at: new Date() };
    nextId.current += 1;
    setEntries((current) => [...current, item].slice(-maximumEntries));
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
      setError(modeError instanceof Error ? modeError.message : 'unable to sync net mode');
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
      sender: callsign(roomRef.current?.stationOrder),
      decoded: `NET MODE → ${nextChannel.toUpperCase()}`,
      morse: '',
      channel: nextChannel,
      kind: 'system',
    });
    void announceChannel(nextChannel);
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

  async function copyNetLink(): Promise<void> {
    if (shareLink.length === 0) {
      return;
    }
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
      if (copyTimer.current !== undefined) {
        window.clearTimeout(copyTimer.current);
      }
      copyTimer.current = window.setTimeout(() => {
        setCopied(false);
      }, 2000);
    } catch {
      const field = shareInputRef.current;
      if (field !== null) {
        field.focus();
        field.select();
      }
      setCopied(false);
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
        sender: callsign(room.stationOrder),
        decoded: text.toUpperCase(),
        morse: encoded,
        channel,
        kind: 'message',
      });
      setMessageDraft('');
      setTapSequence('');
      setError('');
      setLastActivity(Date.now());
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'unable to send message');
    }
  }

  const lastLightEntryId = entries.reduce<number | undefined>(
    (latest, entry) => (entry.kind === 'message' && entry.channel === 'light' ? entry.id : latest),
    undefined,
  );
  const localNick = callsign(status === 'ready' ? roomRef.current?.stationOrder : undefined);
  const badge = error.length > 0 && topic.length === 0 ? 'LINK INVALID' : statusText(status);
  const shareLink =
    initialLink === null ? '' : formatNetLink(initialLink.secret, window.location.origin);
  const showEstablishedPanel = isHost && status !== 'ready' && shareLink.length > 0;
  const stations = status === 'ready' || status === 'full' ? '2/2' : '1/2';
  const idleSeconds = Math.min(
    15 * 60,
    Math.max(0, 15 * 60 - Math.floor((clock.getTime() - lastActivity) / 1000)),
  );
  const idleText = `${String(Math.floor(idleSeconds / 60)).padStart(2, '0')}:${String(
    idleSeconds % 60,
  ).padStart(2, '0')}`;

  return (
    <main className="console-shell" data-tab={mobileTab}>
      <header className="console-top-strip">
        <div className="console-top-brand">
          <a className="console-wordmark" href="/">
            MIDS
          </a>
          <span className="console-top-sep">/</span>
          <span className="console-top-net">
            NET <strong>{topic.length === 0 ? '---- ----' : netId(topic)}</strong>
          </span>
        </div>
        <div className="console-top-readout">
          <span className="console-enc" role="status">
            {status === 'ready' ? 'ENC OK' : badge}
          </span>
          <span>AES 256 GCM</span>
          <span>STATIONS {stations}</span>
          <time dateTime={clock.toISOString()}>{dtg(clock)}</time>
        </div>
      </header>

      <div className="console-body">
        <section
          aria-labelledby="console-tab-log"
          className="console-main"
          id="console-log"
          role="tabpanel"
        >
          {showEstablishedPanel && (
            <section className="room-established" aria-label="Net established">
              <div className="room-established-heading">
                <span className="micro-label">NET ESTABLISHED</span>
                <strong>AWAITING STATION 2</strong>
              </div>
              <div className="room-share-row">
                <input
                  aria-label="Net link"
                  autoCapitalize="off"
                  autoComplete="off"
                  data-1p-ignore="true"
                  data-lpignore="true"
                  onFocus={(event) => {
                    event.currentTarget.select();
                  }}
                  readOnly
                  ref={shareInputRef}
                  spellCheck={false}
                  type="text"
                  value={shareLink}
                />
                <button
                  className="button-outline"
                  onClick={() => {
                    void copyNetLink();
                  }}
                  type="button"
                >
                  {copied ? 'COPIED' : 'COPY LINK'}
                </button>
              </div>
              <p className="room-trust-warning">
                -!- SHARE THIS LINK ONLY WITH THE OTHER STATION. ANYONE WHO HAS IT CAN JOIN THIS
                NET.
              </p>
            </section>
          )}

          {error.length > 0 && (
            <p className="console-error" role="alert">
              {error}
            </p>
          )}

          <RoomTranscript
            entries={entries}
            lastLightEntryId={lastLightEntryId}
            lightOptIn={lightOptIn}
            reducedIntensity={reducedIntensity}
            transcriptRef={transcriptRef}
          />
        </section>

        <aside className="console-rail" aria-label="Net controls">
          <section
            aria-labelledby="console-tab-signal"
            className="rail-section rail-signal"
            id="console-signal"
            role="tabpanel"
          >
            <header className="rail-heading">
              <span className="rail-label">SIGNAL</span>
              <strong>{channel.toUpperCase()}</strong>
            </header>
            <div className="room-channel-switch" role="group" aria-label="Choose transmission mode">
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

            {channel === 'morse' && (
              <p className="rail-note">
                Type normally. Messages are encoded as Morse before they leave this station.
              </p>
            )}

            {channel === 'tap' && (
              <div className="room-tap-controls">
                <p className="rail-note">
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
                  <p className="rail-note">
                    Every LIGHT message is rendered inline as a client-side clip: white for a dot,
                    white for a dash, dim grey for the interval between them.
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
                <p aria-live="polite" className="rail-note">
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
                <p aria-live="polite" className="rail-note">
                  {presenterNotice ||
                    'Unlock audio with a click; incoming VOICE messages play as Morse tones.'}
                </p>
              </div>
            )}
          </section>

          <section
            aria-labelledby="console-tab-ctrl"
            className="rail-section rail-net"
            id="console-ctrl"
            role="tabpanel"
          >
            <header className="rail-heading">
              <span className="rail-label">NET</span>
              <strong>{statusText(status)}</strong>
            </header>
            <dl className="rail-facts">
              <div>
                <dt>NET ID</dt>
                <dd>{topic.length === 0 ? '---- ----' : netId(topic)}</dd>
              </div>
              <div>
                <dt>STATIONS</dt>
                <dd>{stations}</dd>
              </div>
              <div>
                <dt>PROTOCOL</dt>
                <dd>V{String(PROTOCOL_VERSION)}</dd>
              </div>
              <div>
                <dt>CIPHER</dt>
                <dd>AES 256 GCM</dd>
              </div>
              <div>
                <dt>LIFETIME</dt>
                <dd>15 MIN IDLE / 4 HR MAX</dd>
              </div>
            </dl>
            <div className="rail-links">
              <a href="/terms">TERMS</a>
              <a href="/privacy">PRIVACY</a>
              <a href="/about">ABOUT</a>
            </div>
          </section>
        </aside>

        <div className="console-composer">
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
        </div>
      </div>

      <nav aria-label="Console panels" className="console-tabs" role="tablist">
        {(['log', 'signal', 'ctrl'] as const).map((tab) => (
          <button
            aria-controls={`console-${tab}`}
            aria-selected={mobileTab === tab}
            className={mobileTab === tab ? 'console-tab console-tab--active' : 'console-tab'}
            id={`console-tab-${tab}`}
            key={tab}
            onClick={() => {
              setMobileTab(tab);
            }}
            role="tab"
            type="button"
          >
            {tab.toUpperCase()}
          </button>
        ))}
      </nav>

      <footer className="console-status-strip">
        <span>
          <b>LINK</b> {status === 'ready' ? 'ENC OK' : badge}
        </span>
        <span>
          <b>CODE</b> {channel.toUpperCase()}
        </span>
        <span>
          <b>OUTPUT</b> TEXT
        </span>
        <span>
          <b>LATENCY</b> -- MS
        </span>
        <span>
          <b>IDLE</b> {idleText}
        </span>
      </footer>
    </main>
  );
}
