/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import type { RoomPresence, Transport, TransportHandlers } from './transport.ts';

const marker = 'mids-e2e-broadcast-v1';

type BroadcastPacket =
  | { kind: 'probe' }
  | { kind: 'presence'; presence: RoomPresence }
  | { kind: 'leave'; senderId: string }
  | { kind: 'envelope'; senderId: string; envelope: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parsePresence(value: unknown): RoomPresence | undefined {
  if (
    !isRecord(value) ||
    typeof value.senderId !== 'string' ||
    typeof value.hello !== 'string' ||
    !/^[0-9a-f]{64}$/.test(value.hello) ||
    typeof value.joinedAt !== 'number' ||
    !Number.isSafeInteger(value.joinedAt) ||
    typeof value.locked !== 'boolean'
  ) {
    return undefined;
  }
  return {
    senderId: value.senderId,
    hello: value.hello,
    joinedAt: value.joinedAt,
    locked: value.locked,
  };
}

function parsePacket(value: unknown): BroadcastPacket | undefined {
  if (!isRecord(value) || typeof value.kind !== 'string') {
    return undefined;
  }
  if (value.kind === 'probe') {
    return { kind: 'probe' };
  }
  if (value.kind === 'presence') {
    const presence = parsePresence(value.presence);
    return presence === undefined ? undefined : { kind: 'presence', presence };
  }
  if (value.kind === 'leave' && typeof value.senderId === 'string') {
    return { kind: 'leave', senderId: value.senderId };
  }
  if (
    value.kind === 'envelope' &&
    typeof value.senderId === 'string' &&
    typeof value.envelope === 'string'
  ) {
    return { kind: 'envelope', senderId: value.senderId, envelope: value.envelope };
  }
  return undefined;
}

export class BroadcastChannelTransport implements Transport {
  private readonly topic: string;
  private channel: BroadcastChannel | undefined;
  private senderId: string | undefined;
  private handlers: TransportHandlers | undefined;
  private tracked: RoomPresence | undefined;
  private readonly peers = new Map<string, RoomPresence>();

  constructor(topic: string) {
    this.topic = topic;
  }

  connect(senderId: string, handlers: TransportHandlers): Promise<void> {
    if (this.senderId !== undefined && this.senderId !== senderId) {
      return Promise.reject(new Error('transport sender id cannot change'));
    }
    this.senderId = senderId;
    this.handlers = handlers;
    if (this.channel !== undefined) {
      return Promise.resolve();
    }

    const channel = new BroadcastChannel(`${marker}:${this.topic}`);
    this.channel = channel;
    channel.onmessage = (event: MessageEvent<unknown>) => {
      this.receive(event.data);
    };
    channel.postMessage({ kind: 'probe' } satisfies BroadcastPacket);
    return Promise.resolve();
  }

  track(presence: RoomPresence): Promise<void> {
    if (this.channel === undefined || this.senderId !== presence.senderId) {
      return Promise.reject(new Error('transport is not connected for this sender'));
    }
    if (JSON.stringify(this.tracked) === JSON.stringify(presence)) {
      return Promise.resolve();
    }
    this.tracked = presence;
    this.channel.postMessage({ kind: 'presence', presence } satisfies BroadcastPacket);
    this.publishPresence();
    return Promise.resolve();
  }

  send(envelope: string): Promise<void> {
    if (this.channel === undefined || this.senderId === undefined || this.tracked === undefined) {
      return Promise.reject(new Error('transport is not connected'));
    }
    this.channel.postMessage({
      kind: 'envelope',
      senderId: this.senderId,
      envelope,
    } satisfies BroadcastPacket);
    return Promise.resolve();
  }

  disconnect(): Promise<void> {
    if (this.channel === undefined) {
      return Promise.resolve();
    }
    this.channel.postMessage({
      kind: 'leave',
      senderId: this.senderId ?? '',
    } satisfies BroadcastPacket);
    this.channel.close();
    this.channel = undefined;
    this.tracked = undefined;
    this.peers.clear();
    this.publishPresence();
    return Promise.resolve();
  }

  private receive(value: unknown): void {
    const packet = parsePacket(value);
    if (packet === undefined) {
      return;
    }
    if (packet.kind === 'probe') {
      if (this.tracked !== undefined) {
        this.channel?.postMessage({
          kind: 'presence',
          presence: this.tracked,
        } satisfies BroadcastPacket);
      }
      return;
    }
    if (packet.kind === 'presence') {
      if (packet.presence.senderId !== this.senderId) {
        this.peers.set(packet.presence.senderId, packet.presence);
        this.publishPresence();
      }
      return;
    }
    if (packet.kind === 'leave') {
      this.peers.delete(packet.senderId);
      this.publishPresence();
      return;
    }
    if (packet.senderId !== this.senderId) {
      this.handlers?.onMessage({ senderId: packet.senderId, envelope: packet.envelope });
    }
  }

  private publishPresence(): void {
    this.handlers?.onPresence([
      ...this.peers.values(),
      ...(this.tracked === undefined ? [] : [this.tracked]),
    ]);
  }
}
