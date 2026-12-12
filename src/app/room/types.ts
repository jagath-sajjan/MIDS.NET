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
