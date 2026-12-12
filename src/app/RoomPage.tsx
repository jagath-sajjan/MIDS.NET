import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { bytesToHex } from '../core/crypto/hex.ts';
import { deriveSession } from '../core/crypto/session.ts';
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

const maximumEntries = 500;

export function RoomPage() {
  const requestedRoom = new URLSearchParams(window.location.search).get('room') ?? 'link';
  const roomLabel = /^[a-z0-9_-]{1,48}$/i.test(requestedRoom) ? requestedRoom : 'link';
  const [keyDraft, setKeyDraft] = useState('');
  const [keyVisible, setKeyVisible] = useState(false);
  const [keyNotice, setKeyNotice] = useState('');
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
            <RoomTranscript entries={entries} topic={topic} transcriptRef={transcriptRef} />
            <RoomComposer
              localNick={localNick}
              messageDraft={messageDraft}
              onDraft={(value) => {
                setMessageDraft(value);
              }}
              onSubmit={(event) => {
                void sendMessage(event);
              }}
              status={status}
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
