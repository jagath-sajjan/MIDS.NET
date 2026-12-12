/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { atbash } from './atbash.ts';
import { binhex } from './binhex.ts';
import { caesar } from './caesar.ts';
import { morse } from './morse.ts';
import { nato } from './nato.ts';
import type { Codec } from './types.ts';
import { vigenere } from './vigenere.ts';

export type { Codec, CodecOptions } from './types.ts';
export { atbash, binhex, caesar, morse, nato, vigenere };

export const codecs: readonly Codec[] = [morse, nato, binhex, caesar, atbash, vigenere];
