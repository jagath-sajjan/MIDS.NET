import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION } from '../../src/core/version.ts';

describe('protocol version', () => {
  it('tracks the code and output mode revision', () => {
    expect(PROTOCOL_VERSION).toBe(2);
  });
});
