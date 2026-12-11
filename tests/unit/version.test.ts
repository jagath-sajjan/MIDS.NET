import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION } from '../../src/core/version.ts';

describe('protocol version', () => {
  it('starts at one', () => {
    expect(PROTOCOL_VERSION).toBe(1);
  });
});
