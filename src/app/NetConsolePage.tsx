/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { TapKeyController } from '../channels/tap.ts';
import { VoicePresenter } from '../channels/voice.ts';
import {
  codeIds,
  codeRequiresKey,
  labelForCode,
  labelForOutput,
  normalizeKey,
  outputIds,
  supportsTapInput,
  type CodeId,
  type InputMode,
  type OutputId,
} from '../codecs/selection.ts';
import { preparePayload } from '../codecs/input.ts';
import { validatePayload } from '../codecs/payload.ts';
import { deriveSession } from '../core/crypto/session.ts';
import { dtg } from '../core/time.ts';
import { PROTOCOL_VERSION } from '../core/version.ts';
import { createEnvelopeChannel } from '../protocol/envelope.ts';
import { createRateLimiter, type MessageKind } from '../protocol/ratelimit.ts';
import type { ProtocolPayload } from '../protocol/schema.ts';
import { sanitizeMessageText } from '../protocol/text.ts';
import { formatCountdown, lifetimeState } from '../net/lifetime.ts';
import { maximumReconnectAttempts, reconnectDelay } from '../net/reconnect.ts';
import { dropNetLink, formatNetLink, netId, readNetLink, type NetLink } from '../net/link.ts';
import { clearHostIntent, readHostIntent } from '../net/role.ts';
import { Room, type RoomStatus } from '../net/room.ts';
import { useServiceStatus } from './useServiceStatus.ts';
import { createTransport } from '../net/transport.ts';
import { CheatSheet } from './CheatSheet.tsx';
import { RoomComposer } from './room/RoomComposer.tsx';
import { ReportDialog } from './ReportDialog.tsx';
import { RoomTranscript } from './room/RoomTranscript.tsx';
import { statusText } from './room/roomStatus.ts';
import type { TranscriptEntry, TranscriptEntryDraft } from './room/types.ts';
import { useViewportHeight } from './useViewportHeight.ts';

type MobileTab = 'log' | 'signal' | 'ctrl';

type OperatingMode = 'standard' | 'hardcore' | 'helper';

type PresenterPreferences = {
  lightOptIn: boolean;
  reducedIntensity: boolean;
  voiceUnlocked: boolean;
};

type CodeKeys = Record<'caesar' | 'vigenere', string>;

type ClosedState = {
  reason: string;
};

const maximumEntries = 500;

function callsign(order: 1 | 2 | undefined): string {
  return order === 2 ? 'BRAVO-2' : 'ALPHA-1';
}

function peerCallsign(order: 1 | 2 | undefined): string {
  return order === 1 ? 'BRAVO-2' : 'ALPHA-1';
}

function publicTransportError(error: unknown): string {
  const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
  if (
    message.includes('service suspended') ||
    message.includes('quota') ||
    message.includes('rate limit') ||
    message.includes('too many') ||
    message.includes('resource limit') ||
    message.includes('429')
  ) {
    return 'SERVICE SUSPENDED';
  }
  return 'STATION OFFLINE';
}

function signalForPayload(code: CodeId, payload: string): string {
  return code === 'morse' ? payload : '';
}

function keyIsValid(code: CodeId, key: string): boolean {
  try {
    normalizeKey(code, key);
    return true;
  } catch {
    return false;
  }
}

export function NetConsolePage() {
  const serviceStatus = useServiceStatus();
  const [initialLink, setInitialLink] = useState<NetLink | null>(() => {
    try {
      return readNetLink(window.location);
    } catch {
      return null;
    }
  });
  const [code, setCode] = useState<CodeId>('morse');
  const [output, setOutput] = useState<OutputId>('text');
  const [inputMode, setInputMode] = useState<InputMode>('type');
  const [operatingMode, setOperatingMode] = useState<OperatingMode>('standard');
  const [cheatSheetOpen, setCheatSheetOpen] = useState(false);
  const [codeKeys, setCodeKeys] = useState<CodeKeys>({ caesar: '', vigenere: '' });
  const [tapSequence, setTapSequence] = useState('');
  const [tapHeld, setTapHeld] = useState(false);
  const [lightOptIn, setLightOptIn] = useState(false);
  const [reducedIntensity, setReducedIntensity] = useState(true);
  const [presenterNotice, setPresenterNotice] = useState('');
  const [voiceUnlocked, setVoiceUnlocked] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [isHost] = useState(readHostIntent);
  const [copied, setCopied] = useState(false);
  const [closed, setClosed] = useState<ClosedState | null>(null);
  const [connectionFault, setConnectionFault] = useState(false);
  const retryNowRef = useRef<() => void>(() => {});
  const closedRef = useRef(false);
  const startedAt = useRef(Date.now()).current;
  const [rateLimiter] = useState(() => createRateLimiter());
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

  useEffect(() => {
    tapKey.setSymbols(code === 'bin' ? '0' : '.', code === 'bin' ? '1' : '-');
    tapKey.cancel();
    setTapHeld(false);
    setTapSequence('');
    if (!supportsTapInput(code)) {
      setInputMode('type');
    }
  }, [code, tapKey]);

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

  const closeNet = useCallback(
    (reason: string): void => {
      if (closedRef.current) {
        return;
      }
      closedRef.current = true;
      setClosed({ reason });
      const room = roomRef.current;
      roomRef.current = null;
      envelopeRef.current = null;
      if (room !== null) {
        void room.disconnect();
      }
      tapKey.cancel();
      setTapHeld(false);
      setTapSequence('');
      setEntries([]);
      setCodeKeys({ caesar: '', vigenere: '' });
      presenterPreferences.current = {
        lightOptIn: false,
        reducedIntensity: true,
        voiceUnlocked: false,
      };
      setLightOptIn(false);
      setReducedIntensity(true);
      setVoiceUnlocked(false);
      setPresenterNotice('');
      setReportOpen(false);
      setInitialLink(null);
      setStatus('offline');
      setError('');
      setTopic('');
      setLastActivity(Date.now());
      if (copyTimer.current !== undefined) {
        window.clearTimeout(copyTimer.current);
        copyTimer.current = undefined;
      }
      void voicePresenter.close();
    },
    [tapKey, voicePresenter],
  );

  useEffect(() => {
    if (closed !== null) {
      return;
    }
    const lifetime = lifetimeState(startedAt, lastActivity, clock.getTime());
    if (lifetime.expired === 'total') {
      closeNet('4 HOUR LIMIT REACHED');
    } else if (lifetime.expired === 'idle') {
      closeNet('IDLE LIMIT REACHED');
    }
  }, [clock, closeNet, closed, lastActivity, startedAt]);

  useEffect(() => {
    clearHostIntent();
    const lifecycle = { active: true };
    let retryRoom: Room | undefined;
    let retryTimer: number | undefined;
    let retryAttempts = 0;
    let connecting = false;

    function clearRetryTimer(): void {
      if (retryTimer !== undefined) {
        window.clearTimeout(retryTimer);
        retryTimer = undefined;
      }
    }

    function scheduleReconnect(): void {
      if (!lifecycle.active || retryRoom === undefined || retryTimer !== undefined) {
        return;
      }
      if (retryAttempts >= maximumReconnectAttempts) {
        setError((current) => current || 'STATION OFFLINE');
        setConnectionFault(true);
        return;
      }
      const attempt = retryAttempts;
      retryAttempts += 1;
      const delay = reconnectDelay(attempt);
      setError('STATION OFFLINE');
      const runRetry = (): void => {
        if (!lifecycle.active || retryRoom === undefined) {
          retryTimer = undefined;
          return;
        }
        if (connecting) {
          retryTimer = window.setTimeout(runRetry, 250);
          return;
        }
        retryTimer = undefined;
        connecting = true;
        void retryRoom
          .connect()
          .catch((connectError: unknown) => {
            if (lifecycle.active) {
              setError(publicTransportError(connectError));
              scheduleReconnect();
            }
          })
          .finally(() => {
            connecting = false;
          });
      };
      retryTimer = window.setTimeout(runRetry, delay);
    }

    retryNowRef.current = () => {
      if (!lifecycle.active) {
        return;
      }
      if (retryRoom === undefined) {
        setConnectionFault(false);
        void connect();
        return;
      }
      if (connecting) {
        return;
      }
      clearRetryTimer();
      retryAttempts = 0;
      setConnectionFault(false);
      setError('STATION OFFLINE');
      connecting = true;
      void retryRoom
        .connect()
        .catch((connectError: unknown) => {
          if (lifecycle.active) {
            setError(publicTransportError(connectError));
            scheduleReconnect();
          }
        })
        .finally(() => {
          connecting = false;
        });
    };

    if (initialLink !== null) {
      dropNetLink(window.history);
    }
    if (initialLink === null) {
      if (!closedRef.current) {
        setStatus('error');
        setError('LINK INVALID');
      }
      return () => {
        lifecycle.active = false;
        retryNowRef.current = () => undefined;
      };
    }
    if (!serviceStatus.checked) {
      retryNowRef.current = () => undefined;
      return () => {
        lifecycle.active = false;
        retryNowRef.current = () => undefined;
      };
    }
    if (serviceStatus.halt) {
      setStatus('error');
      setError(serviceStatus.message || 'SERVICE SUSPENDED');
      setConnectionFault(true);
      retryNowRef.current = () => undefined;
      return () => {
        lifecycle.active = false;
        retryNowRef.current = () => undefined;
      };
    }
    const link = initialLink;

    function appendEntry(entry: TranscriptEntryDraft): void {
      const item: TranscriptEntry = { ...entry, id: nextId.current, at: new Date() };
      nextId.current += 1;
      setEntries((current) => [...current, item].slice(-maximumEntries));
    }

    function appendWarning(message: string): void {
      appendEntry({
        sender: 'SYSTEM',
        notice: message,
        kind: 'warning',
      });
    }

    async function connect(): Promise<void> {
      try {
        const session = await deriveSession(link.secret);
        if (!lifecycle.active) {
          return;
        }
        const e2e = import.meta.env.MODE === 'e2e';
        const supabaseUrlValue: unknown = import.meta.env.VITE_SUPABASE_URL;
        const apiKeyValue: unknown =
          import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY;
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
        retryRoom = room;
        const envelope = createEnvelopeChannel(session.topic, session.key);
        roomRef.current = room;
        envelopeRef.current = envelope;
        setTopic(session.topic);
        let hasBeenReady = false;
        room.onStatus((nextStatus) => {
          if (!lifecycle.active) {
            return;
          }
          setStatus(nextStatus);
          if (nextStatus === 'ready') {
            if (hasBeenReady) {
              envelopeRef.current = createEnvelopeChannel(session.topic, session.key);
            }
            hasBeenReady = true;
            clearRetryTimer();
            retryAttempts = 0;
            setConnectionFault(false);
            setError('');
          } else if (nextStatus === 'error') {
            scheduleReconnect();
          } else if (nextStatus === 'connecting' || nextStatus === 'waiting') {
            setError('');
          }
        });
        room.onMessage((wire, senderId) => {
          const peer = peerCallsign(room.stationOrder);
          const activeEnvelope = envelopeRef.current;
          if (activeEnvelope === null) {
            return;
          }
          void activeEnvelope
            .decode(wire)
            .then((payload: ProtocolPayload) => {
              if (!lifecycle.active || closedRef.current) {
                return;
              }
              const kind: MessageKind =
                payload.type === 'msg' ? (payload.output ?? 'text') : 'text';
              if (
                (payload.type === 'msg' ||
                  (payload.type === 'ctl' && payload.action === 'radiocheck')) &&
                !rateLimiter.acceptFrom(senderId, kind)
              ) {
                appendWarning('INBOUND TRAFFIC THROTTLED');
                return;
              }

              if (payload.type === 'ctl') {
                if (payload.action === 'mode') {
                  const active = modeRef.current;
                  const resolvedCode = payload.code ?? active.code;
                  const resolvedOutput = payload.output ?? active.output;
                  const modeChanged =
                    resolvedCode !== active.code || resolvedOutput !== active.output;
                  tapKey.cancel();
                  setTapHeld(false);
                  setCode(resolvedCode);
                  setOutput(resolvedOutput);
                  if (modeChanged) {
                    appendEntry({
                      sender: 'SYSTEM',
                      notice: `NET MODE → ${resolvedCode.toUpperCase()} / ${resolvedOutput.toUpperCase()}`,
                      kind: 'system',
                    });
                  }
                  setLastActivity(Date.now());
                  return;
                }
                if (payload.action === 'radiocheck') {
                  appendEntry({
                    sender: 'SYSTEM',
                    notice: 'RADIO CHECK / 5 BY 5 / 120 MS',
                    kind: 'system',
                  });
                  setLastActivity(Date.now());
                  return;
                }
                appendWarning('STATION OFFLINE');
                setLastActivity(Date.now());
                return;
              }

              if (payload.type === 'bye') {
                appendWarning('STATION OFFLINE');
                setLastActivity(Date.now());
                return;
              }

              if (payload.type === 'hello') {
                setLastActivity(Date.now());
                return;
              }

              const receivedCode = payload.code;
              const receivedOutput = payload.output ?? 'text';
              const signal = signalForPayload(receivedCode, payload.payload);
              appendEntry({
                sender: peer,
                payload: payload.payload,
                code: receivedCode,
                output: receivedOutput,
                kind: 'message',
              });
              setLastActivity(Date.now());
              const preferences = presenterPreferences.current;
              if (receivedOutput === 'light') {
                setPresenterNotice(
                  preferences.lightOptIn
                    ? 'LIGHT MESSAGE INBOUND · INLINE CLIP'
                    : 'LIGHT MESSAGE INBOUND · OPT IN TO PLAY THE CLIP',
                );
              }
              if (receivedOutput === 'voice' && preferences.voiceUnlocked) {
                if (signal.length === 0) {
                  setPresenterNotice('VOICE TONES REQUIRE A MORSE PAYLOAD');
                } else {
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
                }
              } else if (receivedOutput === 'voice') {
                setPresenterNotice('VOICE MESSAGE RECEIVED · UNLOCK AUDIO TO PLAY');
              }
            })
            .catch(() => {
              if (!lifecycle.active || closedRef.current) {
                return;
              }
              appendWarning('INVALID TRAFFIC DROPPED');
            });
        });
        connecting = true;
        await room.connect();
        connecting = false;
        if (roomRef.current !== room) {
          await room.disconnect();
        }
      } catch (connectError) {
        connecting = false;
        if (!lifecycle.active) {
          return;
        }
        setStatus('error');
        setError(publicTransportError(connectError));
        if (retryRoom === undefined) {
          setConnectionFault(true);
        } else {
          scheduleReconnect();
        }
      }
    }

    void connect();

    return () => {
      lifecycle.active = false;
      clearRetryTimer();
      retryNowRef.current = () => undefined;
      retryRoom = undefined;
      const room = roomRef.current;
      roomRef.current = null;
      envelopeRef.current = null;
      if (room !== null) {
        void room.disconnect();
      }
      tapKey.cancel();
      void voicePresenter.close();
    };
  }, [
    initialLink,
    rateLimiter,
    serviceStatus.checked,
    serviceStatus.halt,
    serviceStatus.message,
    tapKey,
    voicePresenter,
  ]);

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

  function appendEntry(entry: TranscriptEntryDraft): void {
    const item: TranscriptEntry = { ...entry, id: nextId.current, at: new Date() };
    nextId.current += 1;
    setEntries((current) => [...current, item].slice(-maximumEntries));
  }

  function appendWarning(message: string): void {
    appendEntry({
      sender: 'SYSTEM',
      notice: message,
      kind: 'warning',
    });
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

  async function syncMode(nextCode: CodeId, nextOutput: OutputId): Promise<void> {
    const room = roomRef.current;
    const envelope = envelopeRef.current;
    if (room === null || envelope === null || status !== 'ready') {
      return;
    }
    try {
      const payload: ProtocolPayload = {
        type: 'ctl',
        action: 'mode',
        code: nextCode,
        output: nextOutput,
      };
      await room.send(await envelope.encode(payload));
      setError('');
      setLastActivity(Date.now());
    } catch (modeError) {
      setError(room.status === 'error' ? publicTransportError(modeError) : 'LINK INVALID');
    }
  }

  function selectCode(nextCode: CodeId): void {
    if (code === nextCode || status !== 'ready') {
      return;
    }
    setCode(nextCode);
    setPresenterNotice('');
    appendEntry({
      sender: 'SYSTEM',
      notice: `NET MODE → ${nextCode.toUpperCase()} / ${output.toUpperCase()}`,
      kind: 'system',
    });
    void syncMode(nextCode, output);
  }

  function selectOutput(nextOutput: OutputId): void {
    if (output === nextOutput || status !== 'ready') {
      return;
    }
    setOutput(nextOutput);
    setPresenterNotice('');
    appendEntry({
      sender: 'SYSTEM',
      notice: `NET MODE → ${code.toUpperCase()} / ${nextOutput.toUpperCase()}`,
      kind: 'system',
    });
    void syncMode(code, nextOutput);
  }

  function selectInput(nextInput: InputMode): void {
    if (inputMode === nextInput) {
      return;
    }
    if (nextInput === 'tap' && !supportsTapInput(code)) {
      return;
    }
    tapKey.cancel();
    setTapHeld(false);
    setInputMode(nextInput);
  }

  function selectOperatingMode(nextMode: OperatingMode): void {
    if (operatingMode === nextMode) {
      return;
    }
    setOperatingMode(nextMode);
    setCheatSheetOpen(nextMode === 'helper');
    appendEntry({
      sender: 'SYSTEM',
      notice: `OPERATING MODE → ${nextMode.toUpperCase()}`,
      kind: 'system',
    });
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

  function replayVoice(payload: string): void {
    try {
      voicePresenter.play(payload, 180);
      setPresenterNotice('VOICE REPLAY · 600 HZ TONES');
    } catch (replayError) {
      setPresenterNotice(
        replayError instanceof Error ? replayError.message : 'VOICE PLAYBACK FAILED',
      );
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

  async function transmitPlaintext(rawText: string, sendAsIs = false): Promise<boolean> {
    const room = roomRef.current;
    const envelope = envelopeRef.current;
    if (room === null || envelope === null || status !== 'ready') {
      return false;
    }

    let text: string;
    try {
      text = sanitizeMessageText(rawText);
    } catch {
      setError('LINK INVALID');
      return false;
    }

    if (!rateLimiter.takeSendToken(output)) {
      appendWarning('TRANSMIT THROTTLED');
      return false;
    }

    let encoded: string;
    try {
      encoded = preparePayload(text, code, keyForCode(code), sendAsIs).payload;
    } catch (encodeError) {
      setError(
        encodeError instanceof Error && encodeError.message === 'KEY MISMATCH'
          ? 'KEY MISMATCH'
          : 'LINK INVALID',
      );
      return false;
    }

    try {
      const payload: ProtocolPayload = {
        type: 'msg',
        code,
        payload: encoded,
        output,
      };
      await room.send(await envelope.encode(payload));
      appendEntry({
        sender: callsign(room.stationOrder),
        payload: encoded,
        code,
        output,
        kind: 'message',
      });
      setError('');
      setLastActivity(Date.now());
      return true;
    } catch (sendError) {
      setError(
        room.status === 'error'
          ? publicTransportError(sendError)
          : sendError instanceof Error && sendError.message === 'KEY MISMATCH'
            ? 'KEY MISMATCH'
            : 'LINK INVALID',
      );
      return false;
    }
  }

  async function sendRadiocheck(): Promise<void> {
    const room = roomRef.current;
    const envelope = envelopeRef.current;
    if (room === null || envelope === null || status !== 'ready') {
      return;
    }
    if (!rateLimiter.takeSendToken('text')) {
      appendWarning('TRANSMIT THROTTLED');
      return;
    }
    try {
      await room.send(await envelope.encode({ type: 'ctl', action: 'radiocheck' }));
      appendEntry({
        sender: 'SYSTEM',
        notice: 'RADIO CHECK / 5 BY 5 / 120 MS',
        kind: 'system',
      });
      setError('');
      setLastActivity(Date.now());
    } catch (radiocheckError) {
      setError(room.status === 'error' ? publicTransportError(radiocheckError) : 'LINK INVALID');
    }
  }

  async function sendBye(): Promise<void> {
    const room = roomRef.current;
    const envelope = envelopeRef.current;
    if (room === null || envelope === null || status !== 'ready') {
      return;
    }
    try {
      await room.send(await envelope.encode({ type: 'bye' }));
    } catch {
      return;
    }
  }

  async function runCommand(raw: string): Promise<void> {
    const name = raw.trim().slice(1).split(/\s+/)[0]?.toLowerCase() ?? '';
    switch (name) {
      case 'help':
        appendEntry({
          sender: 'SYSTEM',
          notice: 'COMMANDS /roger /wilco /sayagain /standby /radiocheck /out /wipe /report /help',
          kind: 'system',
        });
        return;
      case 'roger':
        await transmitPlaintext('ROGER');
        return;
      case 'wilco':
        await transmitPlaintext('WILCO');
        return;
      case 'sayagain':
        await transmitPlaintext('SAY AGAIN');
        return;
      case 'standby':
        await transmitPlaintext('STANDBY');
        return;
      case 'radiocheck':
        await sendRadiocheck();
        return;
      case 'out':
        await sendBye();
        closeNet('CLOSED BY STATION');
        return;
      case 'wipe':
        await sendBye();
        closeNet('NET WIPED');
        return;
      case 'report':
        setReportOpen(true);
        return;
      default:
        appendWarning('UNKNOWN COMMAND');
    }
  }

  async function sendTypedMessage(rawText: string, sendAsIs: boolean): Promise<void> {
    if (status !== 'ready') {
      return;
    }
    const draft = rawText.trim();
    if (draft.length === 0) {
      return;
    }
    if (draft.startsWith('/') && !sendAsIs) {
      await runCommand(draft);
      return;
    }
    await transmitPlaintext(draft, sendAsIs);
  }

  async function sendTapMessage(): Promise<void> {
    const room = roomRef.current;
    const envelope = envelopeRef.current;
    if (room === null || envelope === null || status !== 'ready' || !supportsTapInput(code)) {
      return;
    }
    const payloadText = tapSequence.trim();
    if (payloadText.length === 0) {
      return;
    }
    if (!rateLimiter.takeSendToken(output)) {
      appendWarning('TRANSMIT THROTTLED');
      return;
    }
    try {
      validatePayload(code, payloadText);
      await room.send(await envelope.encode({ type: 'msg', code, payload: payloadText, output }));
      appendEntry({
        sender: callsign(room.stationOrder),
        payload: payloadText,
        code,
        output,
        kind: 'message',
      });
      setTapSequence('');
      setError('');
      setLastActivity(Date.now());
    } catch {
      setError('LINK INVALID');
    }
  }

  const lastLightEntryId = entries.reduce<number | undefined>(
    (latest, entry) => (entry.kind === 'message' && entry.output === 'light' ? entry.id : latest),
    undefined,
  );
  const localNick = callsign(status === 'ready' ? roomRef.current?.stationOrder : undefined);
  const reportCallsigns =
    status === 'ready'
      ? `${localNick} / ${peerCallsign(roomRef.current?.stationOrder)}`
      : `${localNick} / STATION OFFLINE`;
  const badge = error.length > 0 && topic.length === 0 ? 'LINK INVALID' : statusText(status);
  const shareLink =
    initialLink === null ? '' : formatNetLink(initialLink.secret, window.location.origin);
  const showEstablishedPanel = isHost && status !== 'ready' && shareLink.length > 0;
  const stations = status === 'ready' || status === 'full' ? '2/2' : '1/2';
  const activeKey = keyForCode(code);
  const lifetime = lifetimeState(startedAt, lastActivity, clock.getTime());
  const idleText = formatCountdown(lifetime.idleRemainingMs);
  const totalText = formatCountdown(lifetime.totalRemainingMs);

  if (closed !== null) {
    return (
      <main className="console-shell console-shell--closed">
        <header className="console-top-strip">
          <div className="console-top-brand">
            <a className="console-wordmark" href="/">
              MIDS
            </a>
            <span className="console-top-sep">/</span>
            <span className="console-top-net">NET CLOSED</span>
          </div>
          <div className="console-top-readout">
            <span className="console-enc" role="status">
              NET CLOSED
            </span>
          </div>
        </header>
        <section aria-labelledby="console-closed-heading" className="console-closed">
          <span className="micro-label">NET CLOSED</span>
          <h1 id="console-closed-heading">{closed.reason}</h1>
          <p>TRANSCRIPT AND KEYS CLEARED. NOTHING IS RETAINED.</p>
          <a className="button-outline" href="/">
            RETURN TO LANDING
          </a>
        </section>
      </main>
    );
  }

  if (connectionFault) {
    return (
      <main className="fault-page fault-page--console" role="alert" aria-live="assertive">
        <span className="micro-label">MIDS / CONNECTION FAULT</span>
        <h1>
          {serviceStatus.halt || error === 'SERVICE SUSPENDED'
            ? 'SERVICE SUSPENDED'
            : 'STATION OFFLINE'}
        </h1>
        {serviceStatus.halt && serviceStatus.message.length > 0 ? (
          <p>{serviceStatus.message}</p>
        ) : null}
        {serviceStatus.halt ? (
          <p>ESTABLISH AND JOIN ARE SUSPENDED BY THE PUBLIC STATUS FILE.</p>
        ) : (
          <p>RECONNECT ATTEMPTS EXHAUSTED. NO MESSAGE WAS AUTOMATICALLY RESENT.</p>
        )}
        <p>TRANSCRIPT AND KEYS ARE HIDDEN WHILE THE LINK IS DOWN.</p>
        {!serviceStatus.halt && (
          <button
            className="button-outline"
            onClick={() => {
              retryNowRef.current();
            }}
            type="button"
          >
            RETRY LINK
          </button>
        )}
        <a className="fault-home-link" href="/">
          RETURN TO LANDING
        </a>
      </main>
    );
  }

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
            decipherEnabled={operatingMode !== 'hardcore'}
            entries={entries}
            lastLightEntryId={lastLightEntryId}
            lightOptIn={lightOptIn}
            onVoiceReplay={replayVoice}
            reducedIntensity={reducedIntensity}
            transcriptRef={transcriptRef}
            voiceUnlocked={voiceUnlocked}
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
                <div className="rail-key-field">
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
                      updateKey(event.currentTarget.value);
                    }}
                    placeholder={code === 'caesar' ? '1 to 25' : 'letters'}
                    spellCheck={false}
                    type="text"
                    value={activeKey}
                  />
                  <span className="rail-key-note" id="room-key-note">
                    SHARE THE KEY OUT OF BAND. IT IS NEVER SENT.
                  </span>
                </div>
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
                {(supportsTapInput(code) ? (['type', 'tap'] as const) : (['type'] as const)).map(
                  (mode) => (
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
                  ),
                )}
              </div>

              {inputMode === 'tap' && (
                <div className="room-tap-controls">
                  <p className="rail-note">
                    {code === 'bin'
                      ? 'Tap for 0, hold for 1. Add a byte gap every 8 bits. Spacebar also works.'
                      : 'Hold the key briefly for a dot, longer for a dash. Add a letter gap between characters; use word gap between words. Spacebar also works.'}
                  </p>
                  <div className="room-tap-readout" aria-live="polite">
                    <span className="micro-label">
                      {code === 'bin' ? 'BIT SEQUENCE' : 'TAP SEQUENCE'}
                    </span>
                    <code>{tapSequence || '—'}</code>
                  </div>
                  <div className="room-tap-actions">
                    <button
                      aria-label={
                        code === 'bin'
                          ? 'Tap key (tap for 0 or hold for 1)'
                          : 'Tap key (hold for dot or dash)'
                      }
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
                      {code === 'bin' ? 'TAP 0 / HOLD 1' : 'HOLD TO TAP'}
                    </button>
                    <button
                      className="utility-button"
                      disabled={status !== 'ready'}
                      onClick={() => {
                        addTapGap(false);
                      }}
                      type="button"
                    >
                      {code === 'bin' ? 'BYTE GAP' : 'LETTER GAP'}
                    </button>
                    {code === 'morse' && (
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
                    )}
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

            <div className="rail-block">
              <header className="rail-heading">
                <span className="rail-label">MODE</span>
                <strong>{operatingMode.toUpperCase()}</strong>
              </header>
              <div
                aria-label="Operating mode"
                className="rail-option-row rail-option-row--mode"
                role="group"
              >
                {(['standard', 'hardcore', 'helper'] as const).map((mode) => (
                  <button
                    aria-pressed={operatingMode === mode}
                    className={
                      operatingMode === mode
                        ? 'room-mode-button room-mode-button--active'
                        : 'room-mode-button'
                    }
                    key={mode}
                    onClick={() => {
                      selectOperatingMode(mode);
                    }}
                    type="button"
                  >
                    {mode.toUpperCase()}
                  </button>
                ))}
              </div>
              <p className="rail-note">
                {operatingMode === 'hardcore'
                  ? 'DECIPHER IS HIDDEN UNTIL STANDARD OR HELPER IS SELECTED.'
                  : operatingMode === 'helper'
                    ? 'CHEAT SHEET OPEN. DECIPHER STAYS AVAILABLE.'
                    : 'STANDARD WORKSPACE WITH LOCAL DECIPHER.'}
              </p>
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
                <dt>IDLE LIMIT</dt>
                <dd>{idleText}</dd>
              </div>
              <div>
                <dt>NET LIMIT</dt>
                <dd>{totalText}</dd>
              </div>
            </dl>
            <div className="rail-links">
              <a href="/terms">TERMS</a>
              <a href="/privacy">PRIVACY</a>
              <a href="/about">ABOUT</a>
              <a href="/abuse">ABUSE</a>
            </div>
          </section>
        </aside>

        <div className="console-composer">
          <RoomComposer
            code={code}
            inputMode={inputMode}
            keyValid={keyIsValid(code, activeKey)}
            localNick={localNick}
            onSubmit={(plaintext, sendAsIs) => {
              void sendTypedMessage(plaintext, sendAsIs);
            }}
            onTapSubmit={() => {
              void sendTapMessage();
            }}
            status={status}
            tapSequence={tapSequence}
          />
        </div>
      </div>

      {reportOpen && (
        <ReportDialog
          callsigns={reportCallsigns}
          entries={entries}
          netId={topic.length === 0 ? '---- ----' : netId(topic)}
          onClose={() => {
            setReportOpen(false);
          }}
        />
      )}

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

      {cheatSheetOpen ? (
        <CheatSheet
          onClose={() => {
            setCheatSheetOpen(false);
          }}
        />
      ) : null}
    </main>
  );
}
