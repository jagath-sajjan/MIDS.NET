/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import type { RoomStatus } from '../../net/room.ts';

export function statusText(status: RoomStatus): string {
  switch (status) {
    case 'offline':
      return 'OFFLINE';
    case 'connecting':
      return 'CONNECTING';
    case 'waiting':
      return 'AWAITING STATION 2';
    case 'ready':
      return 'ENC OK';
    case 'full':
      return 'NET FULL';
    case 'key-mismatch':
      return 'KEY MISMATCH';
    case 'error':
      return 'STATION OFFLINE';
  }
}
