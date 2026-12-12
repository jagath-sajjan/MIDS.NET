/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
export type CodecOptions = {
  format?: 'binary' | 'hex';
  key?: string;
  shift?: number;
};

export type Codec = {
  id: string;
  encode(text: string, opts?: CodecOptions): string;
  decode(text: string, opts?: CodecOptions): string;
};
