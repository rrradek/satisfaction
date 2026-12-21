import { describe, expect, it } from 'vitest';
import { formatVersion } from './version';

describe('formatVersion', () => {
  it.each([
    ['1.1.0', '1.1'],
    ['1.1.1', '1.1.1'],
    ['1.0.0', '1.0'],
    ['2.0.0', '2.0'],
  ])('%s → %s', (input, expected) => {
    expect(formatVersion(input)).toBe(expected);
  });
});
