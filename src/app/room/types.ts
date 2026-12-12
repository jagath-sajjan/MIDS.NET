/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import type { CodeId, OutputId } from '../../codecs/selection.ts';

export type TranscriptEntry = {
  id: number;
  at: Date;
  sender: string;
  decoded: string;
  encoded: string;
  signal: string;
  code: CodeId;
  output: OutputId;
  kind: 'message' | 'system' | 'warning';
};
