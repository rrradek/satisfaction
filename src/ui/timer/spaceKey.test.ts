import { describe, expect, it } from 'vitest';
import { isSpaceBlocked, type SpaceTarget } from './spaceKey';

function target(tagName: string, insideBlocking = false): SpaceTarget {
  return { tagName, closest: () => (insideBlocking ? {} : null) };
}

describe('isSpaceBlocked', () => {
  it('blocks fields and buttons', () => {
    expect(isSpaceBlocked(target('INPUT'))).toBe(true);
    expect(isSpaceBlocked(target('textarea'))).toBe(true);
    expect(isSpaceBlocked(target('BUTTON'))).toBe(true);
  });

  it('blocks the dial and forms (and their children)', () => {
    expect(isSpaceBlocked(target('svg', true))).toBe(true);
    expect(isSpaceBlocked(target('path', true))).toBe(true);
  });

  it('allows the page body and plain elements', () => {
    expect(isSpaceBlocked(target('BODY'))).toBe(false);
    expect(isSpaceBlocked(target('DIV'))).toBe(false);
    expect(isSpaceBlocked(null)).toBe(false);
  });
});
