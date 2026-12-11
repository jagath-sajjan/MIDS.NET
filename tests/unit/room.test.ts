import { describe, expect, it } from 'vitest';
import { InMemoryTransport } from '../../src/net/transport.ts';
import { Room, type RoomStatus } from '../../src/net/room.ts';

const topic = 'mids:test-room';
const secret = new Uint8Array(32).fill(29);

function makeRoom(senderId: string, key = secret) {
  const transport = new InMemoryTransport(topic);
  return {
    transport,
    room: new Room({ topic, secret: key, transport, senderId }),
  };
}

function waitForStatus(room: Room, expected: RoomStatus): Promise<void> {
  if (room.status === expected) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let unsubscribe = () => {};
    unsubscribe = room.onStatus((status) => {
      if (status === expected) {
        unsubscribe();
        resolve();
      }
    });
  });
}

describe('room lifecycle', () => {
  it('confirms a shared key, limits presence to two stations, and sends envelopes', async () => {
    const alpha = makeRoom('alpha');
    const bravo = makeRoom('bravo');
    await alpha.room.connect();
    await waitForStatus(alpha.room, 'waiting');
    const alphaReady = waitForStatus(alpha.room, 'ready');
    await bravo.room.connect();
    await Promise.all([alphaReady, waitForStatus(bravo.room, 'ready')]);

    const received = new Promise<string>((resolve) => {
      bravo.room.onMessage((envelope) => {
        resolve(envelope);
      });
    });
    await alpha.room.send('encrypted-wire-envelope');
    await expect(received).resolves.toBe('encrypted-wire-envelope');

    await Promise.all([alpha.room.connect(), bravo.room.connect()]);
    expect(alpha.transport.trackCalls).toBe(1);
    expect(bravo.transport.trackCalls).toBe(1);

    const charlie = makeRoom('zulu');
    const rejected = waitForStatus(charlie.room, 'full');
    await charlie.room.connect();
    await rejected;
    await Promise.all([
      alpha.room.disconnect(),
      bravo.room.disconnect(),
      charlie.room.disconnect(),
    ]);
  });

  it('rejects a peer that cannot prove the room key', async () => {
    const alpha = makeRoom('alpha');
    const bravo = makeRoom('bravo', new Uint8Array(32).fill(30));
    await alpha.room.connect();
    await waitForStatus(alpha.room, 'waiting');
    const mismatch = waitForStatus(alpha.room, 'key-mismatch');
    await bravo.room.connect();
    await mismatch;

    expect(bravo.room.status).not.toBe('ready');
    await Promise.all([alpha.room.disconnect(), bravo.room.disconnect()]);
  });

  it('reconnects under the same sender id and tracks once per connection', async () => {
    const alpha = makeRoom('alpha');
    const bravo = makeRoom('bravo');
    await alpha.room.connect();
    await waitForStatus(alpha.room, 'waiting');
    await bravo.room.connect();
    await Promise.all([waitForStatus(alpha.room, 'ready'), waitForStatus(bravo.room, 'ready')]);

    await bravo.room.disconnect();
    await waitForStatus(alpha.room, 'waiting');
    const readyAgain = waitForStatus(alpha.room, 'ready');
    await Promise.all([bravo.room.connect(), readyAgain]);

    expect(bravo.room.senderId).toBe('bravo');
    expect(bravo.transport.trackCalls).toBe(2);
    await Promise.all([alpha.room.disconnect(), bravo.room.disconnect()]);
  });

  it('validates room topic, sender id, and secret size', () => {
    const transport = new InMemoryTransport(topic);
    expect(() => new Room({ topic: '', secret, transport, senderId: 'alpha' })).toThrow(
      'invalid room topic',
    );
    expect(
      () => new Room({ topic, secret: new Uint8Array(31), transport, senderId: 'alpha' }),
    ).toThrow('room secret must be 32 bytes');
    expect(() => new Room({ topic, secret, transport, senderId: '' })).toThrow(
      'invalid room sender id',
    );
  });
});
