/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { bytesToHex } from '../core/crypto/hex.ts';
import type { RoomPresence, Transport, TransportMessage } from './transport.ts';

export type RoomStatus =
  'offline' | 'connecting' | 'waiting' | 'ready' | 'full' | 'key-mismatch' | 'error';

export type RoomOptions = {
  topic: string;
  secret: Uint8Array<ArrayBuffer>;
  transport: Transport;
  senderId?: string;
  isHost?: boolean;
};

export type RoomMessageHandler = (envelope: string, senderId: string) => void;
export type RoomStatusHandler = (status: RoomStatus) => void;

const encoder = new TextEncoder();
const helloSalt = encoder.encode('mids.v1');
const helloDomain = encoder.encode('mids.hello.v1');

async function deriveHelloKey(secret: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: helloSalt, info: helloDomain },
    material,
    256,
  );
  return crypto.subtle.importKey('raw', bits, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}

async function helloProof(
  key: CryptoKey,
  topic: string,
  senderId: string,
  joinedAt: number,
  locked: boolean,
): Promise<string> {
  const data = encoder.encode(`${topic}|${senderId}|${String(joinedAt)}|${String(locked)}`);
  return bytesToHex(new Uint8Array(await crypto.subtle.sign('HMAC', key, data)));
}

function equalProof(left: string, right: string): boolean {
  if (left.length !== right.length) {
    return false;
  }
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

function validPresence(value: RoomPresence): boolean {
  return (
    value.senderId.length > 0 &&
    /^[0-9a-f]{64}$/.test(value.hello) &&
    Number.isSafeInteger(value.joinedAt) &&
    value.joinedAt >= 0 &&
    typeof value.locked === 'boolean'
  );
}

export class Room {
  readonly senderId: string;
  private readonly topic: string;
  private readonly secret: Uint8Array<ArrayBuffer>;
  private readonly transport: Transport;
  private readonly joinedAt: number;
  private readonly isHost: boolean;
  private channelLocked = false;
  private lockedPeerId: string | undefined;
  private pinnedPeerId: string | undefined;
  private state: RoomStatus = 'offline';
  private localPresence: RoomPresence | undefined;
  private currentPresence: RoomPresence[] = [];
  private acceptedPeerId: string | undefined;
  private connected = false;
  private tracked = false;
  private connectionPromise: Promise<void> | undefined;
  private presenceRevision = 0;
  private presenceTimer: ReturnType<typeof setTimeout> | undefined;
  private helloKeyPromise: Promise<CryptoKey> | undefined;
  private readonly statusHandlers = new Set<RoomStatusHandler>();
  private readonly messageHandlers = new Set<RoomMessageHandler>();

  constructor(options: RoomOptions) {
    if (options.topic.length === 0 || options.topic.length > 128) {
      throw new Error('invalid room topic');
    }
    if (options.secret.length !== 32) {
      throw new Error('room secret must be 32 bytes');
    }
    this.topic = options.topic;
    this.secret = options.secret.slice();
    this.transport = options.transport;
    this.isHost = options.isHost ?? false;
    this.senderId = options.senderId ?? crypto.randomUUID();
    this.joinedAt = Date.now();
    if (this.senderId.length === 0 || this.senderId.length > 128) {
      throw new Error('invalid room sender id');
    }
  }

  get status(): RoomStatus {
    return this.state;
  }

  get isChannelLocked(): boolean {
    return this.channelLocked;
  }

  get stationOrder(): 1 | 2 | undefined {
    if (this.acceptedPeerId === undefined) {
      return undefined;
    }
    const peer = this.currentPresence.find((record) => record.senderId === this.acceptedPeerId);
    if (peer === undefined) {
      return undefined;
    }
    const localFirst =
      this.joinedAt < peer.joinedAt ||
      (this.joinedAt === peer.joinedAt && this.senderId < peer.senderId);
    return localFirst ? 1 : 2;
  }

  async setChannelLocked(locked: boolean): Promise<void> {
    if (!this.isHost) {
      throw new Error('only the host can lock the channel');
    }
    if (this.channelLocked === locked) {
      return;
    }

    this.channelLocked = locked;
    this.lockedPeerId = locked ? this.acceptedPeerId : undefined;
    if (this.connected) {
      await this.refreshPresence();
    }
  }

  onStatus(handler: RoomStatusHandler): () => void {
    this.statusHandlers.add(handler);
    handler(this.state);
    return () => this.statusHandlers.delete(handler);
  }

  onMessage(handler: RoomMessageHandler): () => void {
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }

  connect(): Promise<void> {
    if (this.connected) {
      return Promise.resolve();
    }
    if (this.connectionPromise !== undefined) {
      return this.connectionPromise;
    }

    const attempt = this.connectInner();
    this.connectionPromise = attempt;
    return attempt.finally(() => {
      if (this.connectionPromise === attempt) {
        this.connectionPromise = undefined;
      }
    });
  }

  async send(envelope: string): Promise<void> {
    if (this.state !== 'ready' || this.acceptedPeerId === undefined) {
      throw new Error('room peer is not confirmed');
    }
    try {
      await this.transport.send(envelope);
    } catch (error) {
      this.handleTransportDisconnect();
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    this.presenceRevision += 1;
    if (this.presenceTimer !== undefined) {
      clearTimeout(this.presenceTimer);
      this.presenceTimer = undefined;
    }
    this.connected = false;
    this.tracked = false;
    this.acceptedPeerId = undefined;
    this.currentPresence = [];
    await this.transport.disconnect();
    this.setStatus('offline');
  }

  private async connectInner(): Promise<void> {
    this.setStatus('connecting');
    try {
      const key = await (this.helloKeyPromise ??= deriveHelloKey(this.secret));
      const hello = await helloProof(
        key,
        this.topic,
        this.senderId,
        this.joinedAt,
        this.channelLocked,
      );
      this.localPresence = {
        senderId: this.senderId,
        hello,
        joinedAt: this.joinedAt,
        locked: this.channelLocked,
      };
      await this.transport.connect(this.senderId, {
        onMessage: (message) => {
          this.receiveMessage(message);
        },
        onPresence: (presence) => {
          this.receivePresence(presence);
        },
        onDisconnect: () => {
          this.handleTransportDisconnect();
        },
      });
      this.connected = true;
      await this.transport.track(this.localPresence);
      this.tracked = true;
    } catch (error) {
      this.connected = false;
      this.tracked = false;
      this.setStatus('error');
      await this.transport.disconnect();
      throw error;
    }
  }

  private receivePresence(presence: RoomPresence[]): void {
    this.currentPresence = presence.filter(validPresence);
    this.presenceRevision += 1;
    if (this.presenceTimer !== undefined) {
      clearTimeout(this.presenceTimer);
    }
    const revision = this.presenceRevision;
    this.presenceTimer = setTimeout(() => {
      this.presenceTimer = undefined;
      void this.reconcilePresence(this.currentPresence, revision);
    }, 100);
  }

  private async reconcilePresence(presence: RoomPresence[], revision: number): Promise<void> {
    if (!this.connected || this.localPresence === undefined) {
      return;
    }

    const bySender = new Map<string, RoomPresence>();
    bySender.set(this.senderId, this.localPresence);
    for (const record of presence) {
      if (validPresence(record) && !bySender.has(record.senderId)) {
        bySender.set(record.senderId, record);
      }
    }

    const ordered = [...bySender.values()].sort(
      (left, right) =>
        left.joinedAt - right.joinedAt || left.senderId.localeCompare(right.senderId),
    );
    const localPresence = bySender.get(this.senderId);
    const preferredPeerId = this.channelLocked ? this.lockedPeerId : this.pinnedPeerId;
    const preferredPeer = preferredPeerId === undefined ? undefined : bySender.get(preferredPeerId);
    const selected =
      localPresence === undefined
        ? []
        : this.channelLocked
          ? preferredPeer === undefined
            ? [localPresence]
            : [localPresence, preferredPeer]
          : preferredPeer === undefined
            ? ordered.slice(0, 2)
            : [localPresence, preferredPeer];
    if (!selected.some((record) => record.senderId === this.senderId)) {
      this.acceptedPeerId = undefined;
      this.setStatus('full');
      if (this.tracked) {
        this.connected = false;
        await this.transport.disconnect();
      }
      return;
    }

    const peer = selected.find((record) => record.senderId !== this.senderId);
    if (peer === undefined) {
      this.acceptedPeerId = undefined;
      this.setStatus('waiting');
      return;
    }

    const key = await (this.helloKeyPromise ??= deriveHelloKey(this.secret));
    const expected = await helloProof(key, this.topic, peer.senderId, peer.joinedAt, peer.locked);
    if (revision !== this.presenceRevision) {
      return;
    }
    if (!equalProof(expected, peer.hello)) {
      this.acceptedPeerId = undefined;
      this.setStatus('key-mismatch');
      if (this.tracked) {
        this.connected = false;
        await this.transport.disconnect();
      }
      return;
    }

    if (
      (this.channelLocked && this.lockedPeerId !== peer.senderId) ||
      (peer.locked && this.pinnedPeerId !== peer.senderId)
    ) {
      this.acceptedPeerId = undefined;
      this.setStatus('full');
      if (this.tracked) {
        this.connected = false;
        await this.transport.disconnect();
      }
      return;
    }

    this.acceptedPeerId = peer.senderId;
    if (!this.channelLocked) {
      this.pinnedPeerId = peer.senderId;
    }
    this.setStatus('ready');
  }

  private async refreshPresence(): Promise<void> {
    const key = await (this.helloKeyPromise ??= deriveHelloKey(this.secret));
    const hello = await helloProof(
      key,
      this.topic,
      this.senderId,
      this.joinedAt,
      this.channelLocked,
    );
    this.localPresence = {
      senderId: this.senderId,
      hello,
      joinedAt: this.joinedAt,
      locked: this.channelLocked,
    };
    await this.transport.track(this.localPresence);
  }

  private handleTransportDisconnect(): void {
    if (!this.connected) {
      return;
    }
    this.connected = false;
    this.tracked = false;
    this.acceptedPeerId = undefined;
    this.currentPresence = [];
    this.presenceRevision += 1;
    if (this.presenceTimer !== undefined) {
      clearTimeout(this.presenceTimer);
      this.presenceTimer = undefined;
    }
    void this.transport.disconnect().catch(() => undefined);
    this.setStatus('error');
  }

  private receiveMessage(message: TransportMessage): void {
    if (this.state !== 'ready' || message.senderId !== this.acceptedPeerId) {
      return;
    }
    for (const handler of this.messageHandlers) {
      handler(message.envelope, message.senderId);
    }
  }

  private setStatus(status: RoomStatus): void {
    if (this.state === status) {
      return;
    }
    this.state = status;
    for (const handler of this.statusHandlers) {
      handler(status);
    }
  }
}
