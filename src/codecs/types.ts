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
