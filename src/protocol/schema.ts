/* SPDX-FileCopyrightText: 2026 MIDS contributors */
/* SPDX-License-Identifier: GPL-3.0-only */
import { z } from 'zod';
import { codeIds, outputIds } from '../codecs/selection.ts';
import { PROTOCOL_VERSION } from '../core/version.ts';

export const codeSchema = z.enum(codeIds);
export const outputSchema = z.enum(outputIds);

export const helloSchema = z
  .object({
    type: z.literal('hello'),
    protocol: z.literal(PROTOCOL_VERSION),
    callsign: z.string().max(16).optional(),
  })
  .strict();

export const msgSchema = z
  .object({
    type: z.literal('msg'),
    code: codeSchema,
    payload: z.string().min(1).max(280),
    output: outputSchema.optional(),
  })
  .strict();

export const ctlSchema = z
  .object({
    type: z.literal('ctl'),
    action: z.enum(['mode', 'radiocheck', 'bye']),
    code: codeSchema.optional(),
    output: outputSchema.optional(),
  })
  .strict();

export const byeSchema = z
  .object({
    type: z.literal('bye'),
  })
  .strict();

export const protocolSchema = z.discriminatedUnion('type', [
  helloSchema,
  msgSchema,
  ctlSchema,
  byeSchema,
]);

export type Hello = z.infer<typeof helloSchema>;
export type Msg = z.infer<typeof msgSchema>;
export type Ctl = z.infer<typeof ctlSchema>;
export type Bye = z.infer<typeof byeSchema>;
export type ProtocolPayload = z.infer<typeof protocolSchema>;
