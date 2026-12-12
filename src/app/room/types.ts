export type MessageChannel = 'morse' | 'tap' | 'light' | 'voice';

export type TranscriptEntry = {
  id: number;
  at: Date;
  sender: string;
  decoded: string;
  morse: string;
  channel: MessageChannel;
  kind: 'message' | 'system';
};
