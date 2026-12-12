/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import {
  RealtimeClient,
  REALTIME_SUBSCRIBE_STATES,
  type RealtimeChannel,
  type RealtimePresenceState,
} from '@supabase/realtime-js';
import { BroadcastChannelTransport } from './broadcast-transport.ts';

export type RoomPresence = {
  senderId: string;
  hello: string;
  joinedAt: number;
  locked: boolean;
};

export type TransportMessage = {
  senderId: string;
  envelope: string;
};

export type TransportHandlers = {
  onMessage(message: TransportMessage): void;
  onPresence(presence: RoomPresence[]): void;
  onDisconnect?(error: Error): void;
};

export interface Transport {
  connect(senderId: string, handlers: TransportHandlers): Promise<void>;
  track(presence: RoomPresence): Promise<void>;
  send(envelope: string): Promise<void>;
  disconnect(): Promise<void>;
}

export type SupabaseTransportConfig = {
  topic: string;
  supabaseUrl: string;
  apiKey: string;
};

function realtimeUrl(supabaseUrl: string): string {
  const url = new URL(supabaseUrl);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('supabase url must use http or https');
  }
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  url.pathname = '/realtime/v1';
  url.search = '';
  url.hash = '';
  return url.toString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parsePresence(value: unknown): RoomPresence | undefined {
  if (
    !isRecord(value) ||
    typeof value.senderId !== 'string' ||
    value.senderId.length === 0 ||
    typeof value.hello !== 'string' ||
    !/^[0-9a-f]{64}$/.test(value.hello) ||
    typeof value.joinedAt !== 'number' ||
    !Number.isSafeInteger(value.joinedAt) ||
    value.joinedAt < 0 ||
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

function flattenPresence(state: RealtimePresenceState<Record<string, unknown>>): RoomPresence[] {
  const records = new Map<string, RoomPresence>();
  for (const values of Object.values(state)) {
    for (const value of values) {
      const presence = parsePresence(value);
      if (presence !== undefined && !records.has(presence.senderId)) {
        records.set(presence.senderId, presence);
      }
    }
  }
  return [...records.values()];
}

export class SupabaseTransport implements Transport {
  private readonly config: SupabaseTransportConfig;
  private client: RealtimeClient | undefined;
  private channel: RealtimeChannel | undefined;
  private senderId: string | undefined;
  private handlers: TransportHandlers | undefined;
  private trackPromise: Promise<void> | undefined;
  private trackedPresence: string | undefined;

  constructor(config: SupabaseTransportConfig) {
    this.config = config;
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

    this.client ??= new RealtimeClient(realtimeUrl(this.config.supabaseUrl), {
      params: { apikey: this.config.apiKey },
    });
    const channel = this.client.channel(this.config.topic, {
      config: {
        broadcast: { ack: true, self: false },
        presence: { key: senderId, enabled: true },
      },
    });
    this.channel = channel;
    channel.on('broadcast', { event: 'mids-envelope' }, (message) => {
      const payload: unknown = message.payload;
      if (
        !isRecord(payload) ||
        typeof payload.senderId !== 'string' ||
        typeof payload.envelope !== 'string'
      ) {
        return;
      }
      this.handlers?.onMessage({ senderId: payload.senderId, envelope: payload.envelope });
    });
    channel.on('presence', { event: 'sync' }, () => {
      this.handlers?.onPresence(flattenPresence(channel.presenceState<Record<string, unknown>>()));
    });

    return new Promise((resolve, reject) => {
      let settled = false;
      channel.subscribe((status, error) => {
        if (this.channel !== channel) {
          return;
        }
        if (status === REALTIME_SUBSCRIBE_STATES.SUBSCRIBED) {
          if (!settled) {
            settled = true;
            resolve();
          }
        } else {
          const failure = error ?? new Error(`realtime subscription ${status.toLowerCase()}`);
          if (!settled) {
            settled = true;
            this.channel = undefined;
            void this.client?.removeChannel(channel);
            reject(failure);
          } else {
            this.handlers?.onDisconnect?.(failure);
          }
        }
      });
    });
  }

  async track(presence: RoomPresence): Promise<void> {
    if (this.channel === undefined || this.senderId !== presence.senderId) {
      throw new Error('transport is not connected for this sender');
    }
    const serialized = JSON.stringify(presence);
    if (this.trackedPresence === serialized) {
      return;
    }
    if (this.trackPromise !== undefined) {
      return this.trackPromise;
    }

    const tracking = this.channel.track(presence).then((status) => {
      if (status !== 'ok') {
        throw new Error(`presence tracking failed: ${status}`);
      }
      this.trackedPresence = serialized;
    });
    this.trackPromise = tracking.finally(() => {
      this.trackPromise = undefined;
    });
    return this.trackPromise;
  }

  async send(envelope: string): Promise<void> {
    if (this.channel === undefined || this.senderId === undefined) {
      throw new Error('transport is not connected');
    }
    const status = await this.channel.send({
      type: 'broadcast',
      event: 'mids-envelope',
      payload: { senderId: this.senderId, envelope },
    });
    if (status !== 'ok') {
      throw new Error(`realtime send failed: ${status}`);
    }
  }

  async disconnect(): Promise<void> {
    const channel = this.channel;
    this.channel = undefined;
    this.handlers = undefined;
    this.trackPromise = undefined;
    this.trackedPresence = undefined;
    if (channel !== undefined && this.client !== undefined) {
      await this.client.removeChannel(channel);
    }
  }
}

type MemoryEndpoint = InMemoryTransport;
const memoryRooms = new Map<string, Set<MemoryEndpoint>>();

export class InMemoryTransport implements Transport {
  private readonly topic: string;
  private senderId: string | undefined;
  private handlers: TransportHandlers | undefined;
  private presence: RoomPresence | undefined;
  private connected = false;
  trackCalls = 0;

  constructor(topic: string) {
    this.topic = topic;
  }

  connect(senderId: string, handlers: TransportHandlers): Promise<void> {
    if (this.senderId !== undefined && this.senderId !== senderId) {
      return Promise.reject(new Error('transport sender id cannot change'));
    }
    this.senderId = senderId;
    this.handlers = handlers;
    if (!this.connected) {
      const peers = memoryRooms.get(this.topic) ?? new Set<MemoryEndpoint>();
      peers.add(this);
      memoryRooms.set(this.topic, peers);
      this.connected = true;
    }
    this.publishPresence();
    return Promise.resolve();
  }

  track(presence: RoomPresence): Promise<void> {
    if (!this.connected || presence.senderId !== this.senderId) {
      return Promise.reject(new Error('transport is not connected for this sender'));
    }
    if (JSON.stringify(this.presence) === JSON.stringify(presence)) {
      return Promise.resolve();
    }
    this.trackCalls += 1;
    this.presence = presence;
    this.publishPresence();
    return Promise.resolve();
  }

  send(envelope: string): Promise<void> {
    if (!this.connected || this.senderId === undefined || this.presence === undefined) {
      return Promise.reject(new Error('transport is not connected'));
    }
    for (const peer of memoryRooms.get(this.topic) ?? []) {
      if (peer !== this && peer.connected && peer.presence !== undefined) {
        peer.handlers?.onMessage({ senderId: this.senderId, envelope });
      }
    }
    return Promise.resolve();
  }

  disconnect(): Promise<void> {
    if (!this.connected) {
      return Promise.resolve();
    }
    const peers = memoryRooms.get(this.topic);
    peers?.delete(this);
    if (peers?.size === 0) {
      memoryRooms.delete(this.topic);
    }
    this.connected = false;
    this.presence = undefined;
    this.publishPresence();
    return Promise.resolve();
  }

  private publishPresence(): void {
    const presence = [...(memoryRooms.get(this.topic) ?? [])].flatMap((peer) =>
      peer.presence === undefined ? [] : [peer.presence],
    );
    for (const peer of memoryRooms.get(this.topic) ?? []) {
      peer.handlers?.onPresence(presence);
    }
  }
}

export function createTransport(config: SupabaseTransportConfig): Transport {
  if (import.meta.env.MODE === 'e2e') {
    return new BroadcastChannelTransport(config.topic);
  }
  return new SupabaseTransport(config);
}
