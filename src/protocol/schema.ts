import { z } from 'zod';

const candidateSchema = z
  .object({
    candidate: z.string().min(1).max(2048),
    sdpMid: z.string().max(256).nullable(),
    sdpMLineIndex: z.number().int().min(0).max(65535).nullable(),
    usernameFragment: z.string().max(256).nullable().optional(),
  })
  .strict();

export const msgSchema = z
  .object({
    type: z.literal('msg'),
    text: z.string().max(4096),
    channel: z.enum(['morse', 'tap', 'light', 'voice']).optional(),
  })
  .strict();

export const modeSchema = z
  .object({
    type: z.literal('mode'),
    channel: z.enum(['morse', 'tap', 'light', 'voice']),
  })
  .strict();

export const signalSchema = z
  .object({
    type: z.literal('signal'),
    description: z
      .object({
        type: z.enum(['offer', 'answer']),
        sdp: z.string().min(1).max(4096),
      })
      .strict(),
    candidates: z.array(candidateSchema).max(64),
  })
  .strict();

export const sysSchema = z
  .object({
    type: z.literal('sys'),
    event: z.enum(['connected', 'disconnected', 'error']),
  })
  .strict();

export const protocolSchema = z.discriminatedUnion('type', [
  msgSchema,
  modeSchema,
  signalSchema,
  sysSchema,
]);

export type Msg = z.infer<typeof msgSchema>;
export type Mode = z.infer<typeof modeSchema>;
export type Signal = z.infer<typeof signalSchema>;
export type Sys = z.infer<typeof sysSchema>;
export type ProtocolPayload = z.infer<typeof protocolSchema>;
