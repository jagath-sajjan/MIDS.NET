/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import type { CodeId, OutputId } from '../../codecs/selection.ts';

export type MessageEntry = {
  id: number;
  at: Date;
  sender: string;
  kind: 'message';
  code: CodeId;
  output: OutputId;
  payload: string;
};

export type NoticeEntry = {
  id: number;
  at: Date;
  sender: 'SYSTEM';
  kind: 'system' | 'warning';
  notice: string;
};

export type TranscriptEntry = MessageEntry | NoticeEntry;

export type TranscriptEntryDraft = Omit<MessageEntry, 'id' | 'at'> | Omit<NoticeEntry, 'id' | 'at'>;
