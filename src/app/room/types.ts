export type TranscriptEntry = {
  id: number;
  at: Date;
  sender: string;
  decoded: string;
  morse: string;
  kind: 'message' | 'system';
};
