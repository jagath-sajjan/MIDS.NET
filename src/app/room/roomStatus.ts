import { base64UrlToBytes } from '../../core/crypto/b64url.ts';
import { hexToBytes } from '../../core/crypto/hex.ts';
import type { RoomStatus } from '../../net/room.ts';

export function decodeRoomKey(value: string): Uint8Array<ArrayBuffer> {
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

export function statusText(status: RoomStatus): string {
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
