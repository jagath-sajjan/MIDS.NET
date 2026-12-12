import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { base64UrlToBytes } from '../core/crypto/b64url.ts';
import { hexToBytes } from '../core/crypto/hex.ts';
import { deriveSession } from '../core/crypto/session.ts';
import { mil } from '../core/time.ts';
import { morse } from '../codecs/morse.ts';
import { createEnvelopeChannel } from '../protocol/envelope.ts';
import type { ProtocolPayload } from '../protocol/schema.ts';
import { Room, type RoomStatus } from '../net/room.ts';
import { createTransport } from '../net/transport.ts';

type TranscriptEntry = {
  id: number;
  at: Date;
  sender: string;
  decoded: string;
  morse: string;
  kind: 'message' | 'system';
};

const maximumEntries = 500;

function decodeRoomKey(value: string): Uint8Array<ArrayBuffer> {
  const key = value.trim();
  let bytes: Uint8Array<ArrayBuffer>;
  if (/^[0-9a-f]{64}$/i.test(key)) {
    bytes = hexToBytes(key);
  } else {
    bytes = base64UrlToBytes(key);
  }
  if (bytes.length !== 32) {
    throw new Error('room key must encode exactly 32 bytes');
  }
  return bytes;
}

function statusText(status: RoomStatus): string {
  switch (status) {
    case 'offline':
      return 'OFFLINE';
    case 'connecting':
      return 'CONNECTING';
    case 'waiting':
      return 'WAITING FOR STATION';
    case 'ready':
      return 'KEY CONFIRMED';
    case 'full':
      return 'CHANNEL FULL / 1:1 LIMIT';
    case 'key-mismatch':
      return 'KEY CONFIRMATION FAILED';
    case 'error':
      return 'LINK ERROR';
  }
}

export function RoomPage() {
  const requestedRoom = new URLSearchParams(window.location.search).get('room') ?? 'link';
  const roomLabel = /^[a-z0-9_-]{1,48}$/i.test(requestedRoom) ? requestedRoom : 'link';
  const [keyDraft, setKeyDraft] = useState('');
  const [messageDraft, setMessageDraft] = useState('');
  const [status, setStatus] = useState<RoomStatus>('offline');
  const [error, setError] = useState('');
  const [joined, setJoined] = useState(false);
  const [topic, setTopic] = useState('');
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const [localNick, setLocalNick] = useState('ALPHA-1');
  const roomRef = useRef<Room | null>(null);
  const envelopeRef = useRef<ReturnType<typeof createEnvelopeChannel> | null>(null);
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
    },
    [],
  );

  function appendEntry(entry: Omit<TranscriptEntry, 'id' | 'at'>): void {
    const item: TranscriptEntry = { ...entry, id: nextId.current, at: new Date() };
    nextId.current += 1;
    setEntries((current) => [...current, item].slice(-maximumEntries));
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
            if (payload.type !== 'msg') {
              return;
            }
            try {
              appendEntry({
                sender: `STATION-${senderId.slice(0, 4).toUpperCase()}`,
                decoded: morse.decode(payload.text),
                morse: payload.text,
                kind: 'message',
              });
            } catch {
              appendEntry({
                sender: 'SYSTEM',
                decoded: 'received unsupported morse payload',
                morse: payload.text,
                kind: 'system',
              });
            }
          })
          .catch(() => {
            appendEntry({
              sender: 'SYSTEM',
              decoded: 'received invalid encrypted message',
              morse: '',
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

  async function sendMessage(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const room = roomRef.current;
    const envelope = envelopeRef.current;
    const text = messageDraft.trim();
    if (room === null || envelope === null || status !== 'ready' || text.length === 0) {
      return;
    }

    try {
      const encoded = morse.encode(text);
      const wire = await envelope.encode({ type: 'msg', text: encoded });
      await room.send(wire);
      appendEntry({
        sender: localNick,
        decoded: text.toUpperCase(),
        morse: encoded,
        kind: 'message',
      });
      setMessageDraft('');
      setError('');
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'unable to send message');
    }
  }

  const statusClass = `room-status room-status--${status.replace('-', '')}`;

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
          <form
            className="room-join-form"
            onSubmit={(event) => {
              void joinRoom(event);
            }}
          >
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
                  setKeyDraft(event.currentTarget.value);
                }}
                spellCheck={false}
                type="password"
                value={keyDraft}
              />
            </label>
            <button className="room-join-button" disabled={status === 'connecting'} type="submit">
              {status === 'connecting' ? 'JOINING LINK…' : 'JOIN LINK'}{' '}
              <span aria-hidden="true">↵</span>
            </button>
          </form>
        )}

        {joined && (
          <>
            <div className="room-transcript-wrap">
              <div className="room-transcript-heading">
                <span className="micro-label">MORSE TRAFFIC</span>
                <span className="room-topic-id">{topic}</span>
              </div>
              <div className="room-transcript" ref={transcriptRef}>
                {entries.map((entry) => (
                  <article className={`room-entry room-entry--${entry.kind}`} key={entry.id}>
                    <time dateTime={entry.at.toISOString()}>{mil(entry.at)}</time>
                    <strong>{entry.sender}</strong>
                    <span className="room-decoded">{entry.decoded}</span>
                    <code>{entry.morse}</code>
                  </article>
                ))}
                {entries.length === 0 && (
                  <p className="room-empty">Waiting for a confirmed station.</p>
                )}
              </div>
            </div>
            <form
              className="room-message-form"
              onSubmit={(event) => {
                void sendMessage(event);
              }}
            >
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
                  setMessageDraft(event.currentTarget.value);
                }}
                placeholder={
                  status === 'ready'
                    ? 'enter a message to send as Morse'
                    : 'waiting for key confirmation'
                }
                value={messageDraft}
              />
              <button
                disabled={status !== 'ready' || messageDraft.trim().length === 0}
                type="submit"
              >
                SEND
              </button>
            </form>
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
