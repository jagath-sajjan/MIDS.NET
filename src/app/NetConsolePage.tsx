import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type SubmitEvent,
} from 'react';
import { TapKeyController } from '../channels/tap.ts';
import { VoicePresenter } from '../channels/voice.ts';
import {
  codeIds,
  codeRequiresKey,
  decodeForCode,
  encodeForCode,
  inputForLegacyChannel,
  labelForCode,
  labelForOutput,
  normalizeKey,
  outputForLegacyChannel,
  outputIds,
  type CodeId,
  type InputMode,
  type OutputId,
} from '../codecs/selection.ts';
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

type MobileTab = 'log' | 'signal' | 'ctrl';

type PresenterPreferences = {
  lightOptIn: boolean;
  reducedIntensity: boolean;
  voiceUnlocked: boolean;
};

type CodeKeys = Record<'caesar' | 'vigenere', string>;

const maximumEntries = 500;

function callsign(order: 1 | 2 | undefined): string {
  return order === 2 ? 'BRAVO-2' : 'ALPHA-1';
}

function peerCallsign(order: 1 | 2 | undefined): string {
  return order === 1 ? 'BRAVO-2' : 'ALPHA-1';
}

function signalFor(text: string): string {
  try {
    return morse.encode(text.toUpperCase());
  } catch {
    return '';
  }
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
  const [code, setCode] = useState<CodeId>('morse');
  const [output, setOutput] = useState<OutputId>('text');
  const [inputMode, setInputMode] = useState<InputMode>('type');
  const [codeKeys, setCodeKeys] = useState<CodeKeys>({ caesar: '3', vigenere: '' });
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
  const modeRef = useRef<{ code: CodeId; output: OutputId; key: string }>({
    code: 'morse',
    output: 'text',
    key: '',
  });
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

  useEffect(() => {
    modeRef.current = {
      code,
      output,
      key: code === 'caesar' ? codeKeys.caesar : code === 'vigenere' ? codeKeys.vigenere : '',
    };
  }, [code, codeKeys, output]);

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
                const active = modeRef.current;
                const legacyOutput =
                  payload.channel === undefined
                    ? undefined
                    : outputForLegacyChannel(payload.channel);
                const legacyInput =
                  payload.channel === undefined
                    ? undefined
                    : inputForLegacyChannel(payload.channel);
                const resolvedCode = payload.code ?? (payload.channel ? 'morse' : active.code);
                const resolvedOutput = payload.output ?? legacyOutput ?? active.output;
                const modeChanged =
                  resolvedCode !== active.code || resolvedOutput !== active.output;
                tapKey.cancel();
                setTapHeld(false);
                setCode(resolvedCode);
                setOutput(resolvedOutput);
                if (legacyInput !== undefined) {
                  setInputMode(legacyInput);
                }
                if (
                  payload.key !== undefined &&
                  (resolvedCode === 'caesar' || resolvedCode === 'vigenere')
                ) {
                  setCodeKeys((current) => ({ ...current, [resolvedCode]: payload.key ?? '' }));
                }
                if (modeChanged) {
                  appendEntry({
                    sender: peer,
                    decoded: `NET MODE → ${resolvedCode.toUpperCase()} / ${resolvedOutput.toUpperCase()}`,
                    encoded: '',
                    signal: '',
                    code: resolvedCode,
                    output: resolvedOutput,
                    kind: 'system',
                  });
                }
                return;
              }
              if (payload.type !== 'msg') {
                return;
              }
              const active = modeRef.current;
              const receivedCode = payload.code ?? 'morse';
              const receivedOutput =
                payload.output ??
                (payload.channel === undefined ? 'text' : outputForLegacyChannel(payload.channel));
              const receivedKey =
                payload.key ??
                (receivedCode === active.code ? active.key : receivedCode === 'caesar' ? '3' : '');
              try {
                const decoded = decodeForCode(payload.text, receivedCode, receivedKey);
                const signal = receivedOutput === 'text' ? '' : signalFor(decoded);
                appendEntry({
                  sender: peer,
                  decoded: decoded.toUpperCase(),
                  encoded: payload.text,
                  signal,
                  code: receivedCode,
                  output: receivedOutput,
                  kind: 'message',
                });
                const preferences = presenterPreferences.current;
                if (receivedOutput === 'light') {
                  setPresenterNotice(
                    preferences.lightOptIn
                      ? 'LIGHT MESSAGE INBOUND · INLINE CLIP'
                      : 'LIGHT MESSAGE INBOUND · OPT IN TO PLAY THE CLIP',
                  );
                }
                if (receivedOutput === 'voice' && preferences.voiceUnlocked) {
                  try {
                    voicePresenter.play(signal, 180);
                    setPresenterNotice('INCOMING VOICE MESSAGE · 600 HZ TONES');
                  } catch (presenterError) {
                    setPresenterNotice(
                      presenterError instanceof Error
                        ? presenterError.message
                        : 'VOICE PLAYBACK FAILED',
                    );
                  }
                } else if (receivedOutput === 'voice') {
                  setPresenterNotice('VOICE MESSAGE RECEIVED · UNLOCK AUDIO TO PLAY');
                }
              } catch {
                appendEntry({
                  sender: 'SYSTEM',
                  decoded: 'INVALID TRAFFIC DROPPED',
                  encoded: '',
                  signal: '',
                  code: receivedCode,
                  output: 'text',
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
                decoded: 'INVALID TRAFFIC DROPPED',
                encoded: '',
                signal: '',
                code: 'morse',
                output: 'text',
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
    if (status !== 'ready' || inputMode !== 'tap') {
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
  }, [inputMode, status, tapKey]);

  function appendEntry(entry: Omit<TranscriptEntry, 'id' | 'at'>): void {
    const item: TranscriptEntry = { ...entry, id: nextId.current, at: new Date() };
    nextId.current += 1;
    setEntries((current) => [...current, item].slice(-maximumEntries));
  }

  function keyForCode(nextCode: CodeId): string {
    if (nextCode === 'caesar') {
      return codeKeys.caesar;
    }
    if (nextCode === 'vigenere') {
      return codeKeys.vigenere;
    }
    return '';
  }

  async function syncMode(nextCode: CodeId, nextOutput: OutputId, nextKey: string): Promise<void> {
    const room = roomRef.current;
    const envelope = envelopeRef.current;
    if (room === null || envelope === null || status !== 'ready') {
      return;
    }
    try {
      const payload: ProtocolPayload = {
        type: 'mode',
        code: nextCode,
        output: nextOutput,
        ...(codeRequiresKey(nextCode) && nextKey.length > 0 ? { key: nextKey } : {}),
      };
      await room.send(await envelope.encode(payload));
      setError('');
    } catch (modeError) {
      setError(modeError instanceof Error ? modeError.message : 'KEY MISMATCH');
    }
  }

  function selectCode(nextCode: CodeId): void {
    if (code === nextCode || status !== 'ready') {
      return;
    }
    setCode(nextCode);
    setPresenterNotice('');
    const nextKey = keyForCode(nextCode);
    appendEntry({
      sender: callsign(roomRef.current?.stationOrder),
      decoded: `NET MODE → ${nextCode.toUpperCase()} / ${output.toUpperCase()}`,
      encoded: '',
      signal: '',
      code: nextCode,
      output,
      kind: 'system',
    });
    void syncMode(nextCode, output, nextKey);
  }

  function selectOutput(nextOutput: OutputId): void {
    if (output === nextOutput || status !== 'ready') {
      return;
    }
    setOutput(nextOutput);
    setPresenterNotice('');
    appendEntry({
      sender: callsign(roomRef.current?.stationOrder),
      decoded: `NET MODE → ${code.toUpperCase()} / ${nextOutput.toUpperCase()}`,
      encoded: '',
      signal: '',
      code,
      output: nextOutput,
      kind: 'system',
    });
    void syncMode(code, nextOutput, keyForCode(code));
  }

  function selectInput(nextInput: InputMode): void {
    if (inputMode === nextInput) {
      return;
    }
    tapKey.cancel();
    setTapHeld(false);
    setInputMode(nextInput);
  }

  function updateKey(nextKey: string): void {
    if (code === 'caesar') {
      setCodeKeys((current) => ({ ...current, caesar: nextKey.slice(0, 2) }));
      return;
    }
    if (code === 'vigenere') {
      setCodeKeys((current) => ({ ...current, vigenere: nextKey.toUpperCase().slice(0, 32) }));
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
      const decodedText =
        inputMode === 'tap' ? morse.decode(tapSequence.trim()) : messageDraft.trim();
      if (decodedText.length === 0) {
        return;
      }
      const key = keyForCode(code);
      const encoded = encodeForCode(decodedText, code, normalizeKey(code, key));
      const signal = output === 'text' ? '' : signalFor(decodedText);
      const payload: ProtocolPayload = {
        type: 'msg',
        text: encoded,
        code,
        output,
        ...(codeRequiresKey(code) && key.length > 0 ? { key: normalizeKey(code, key) } : {}),
      };
      const wire = await envelope.encode(payload);
      await room.send(wire);
      appendEntry({
        sender: callsign(room.stationOrder),
        decoded: decodedText.toUpperCase(),
        encoded,
        signal,
        code,
        output,
        kind: 'message',
      });
      setMessageDraft('');
      setTapSequence('');
      setError('');
      setLastActivity(Date.now());
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'LINK INVALID');
    }
  }

  const lastLightEntryId = entries.reduce<number | undefined>(
    (latest, entry) => (entry.kind === 'message' && entry.output === 'light' ? entry.id : latest),
    undefined,
  );
  const localNick = callsign(status === 'ready' ? roomRef.current?.stationOrder : undefined);
  const badge = error.length > 0 && topic.length === 0 ? 'LINK INVALID' : statusText(status);
  const shareLink =
    initialLink === null ? '' : formatNetLink(initialLink.secret, window.location.origin);
  const showEstablishedPanel = isHost && status !== 'ready' && shareLink.length > 0;
  const stations = status === 'ready' || status === 'full' ? '2/2' : '1/2';
  const activeKey = keyForCode(code);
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
            <div className="rail-block">
              <header className="rail-heading">
                <span className="rail-label">CODE</span>
                <strong>{labelForCode(code)}</strong>
              </header>
              <div
                className="rail-option-row rail-option-row--code"
                role="group"
                aria-label="Choose code"
              >
                {codeIds.map((mode) => (
                  <button
                    aria-pressed={code === mode}
                    className={
                      code === mode
                        ? 'room-mode-button room-mode-button--active'
                        : 'room-mode-button'
                    }
                    disabled={status !== 'ready'}
                    key={mode}
                    onClick={() => {
                      selectCode(mode);
                    }}
                    type="button"
                  >
                    {labelForCode(mode)}
                  </button>
                ))}
              </div>
              {codeRequiresKey(code) && (
                <label className="rail-key-field">
                  <span className="rail-label">{code === 'caesar' ? 'SHIFT KEY' : 'KEY WORD'}</span>
                  <input
                    autoCapitalize="off"
                    autoComplete="off"
                    data-1p-ignore="true"
                    data-lpignore="true"
                    inputMode={code === 'caesar' ? 'numeric' : 'text'}
                    onBlur={() => {
                      void syncMode(code, output, activeKey);
                    }}
                    onChange={(event) => {
                      updateKey(event.currentTarget.value);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.currentTarget.blur();
                      }
                    }}
                    placeholder={code === 'caesar' ? '3' : 'letters'}
                    spellCheck={false}
                    type="text"
                    value={activeKey}
                  />
                  <span className="rail-key-note">KEY SYNCED INSIDE THE ENCRYPTED MODE</span>
                </label>
              )}
            </div>

            <div className="rail-block">
              <header className="rail-heading">
                <span className="rail-label">OUTPUT</span>
                <strong>{labelForOutput(output)}</strong>
              </header>
              <div
                className="rail-option-row rail-option-row--output"
                role="group"
                aria-label="Choose output"
              >
                {outputIds.map((mode) => (
                  <button
                    aria-pressed={output === mode}
                    className={
                      output === mode
                        ? 'room-mode-button room-mode-button--active'
                        : 'room-mode-button'
                    }
                    disabled={status !== 'ready'}
                    key={mode}
                    onClick={() => {
                      selectOutput(mode);
                    }}
                    type="button"
                  >
                    {labelForOutput(mode)}
                  </button>
                ))}
              </div>

              {output === 'light' && (
                <div className="room-presenter-controls">
                  <div className="room-presenter-options">
                    <p className="rail-note">
                      INLINE LIGHT CLIP / WHITE DOT / WHITE DASH / DIM GREY INTERVAL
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
                      <span>Flashing can trigger seizures. I opt in to animated clips.</span>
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
                    {presenterNotice || 'ANIMATES AFTER OPT IN / STAYS IN TRANSCRIPT'}
                  </p>
                </div>
              )}

              {output === 'voice' && (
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
            </div>

            <div className="rail-block">
              <header className="rail-heading">
                <span className="rail-label">INPUT</span>
                <strong>{inputMode.toUpperCase()}</strong>
              </header>
              <div
                className="rail-option-row rail-option-row--input"
                role="group"
                aria-label="Choose input method"
              >
                {(['type', 'tap'] as const).map((mode) => (
                  <button
                    aria-pressed={inputMode === mode}
                    className={
                      inputMode === mode
                        ? 'room-mode-button room-mode-button--active'
                        : 'room-mode-button'
                    }
                    key={mode}
                    onClick={() => {
                      selectInput(mode);
                    }}
                    type="button"
                  >
                    {mode.toUpperCase()}
                  </button>
                ))}
              </div>

              {inputMode === 'tap' && (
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
            </div>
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
            code={code}
            inputMode={inputMode}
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
          <b>CODE</b> {labelForCode(code)}
        </span>
        <span>
          <b>OUTPUT</b> {labelForOutput(output)}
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
