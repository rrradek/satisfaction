import { describe, expect, it } from 'vitest';
import {
  angleFromPoint,
  handAngle,
  overArcPath,
  polar,
  tickPaths,
  wedgePath,
} from './dialGeometry';

describe('dial geometry', () => {
  it('puts 0 at 12 o’clock and a quarter turn at 3 o’clock', () => {
    const top = polar(10, 0);
    expect(top.x).toBeCloseTo(0);
    expect(top.y).toBeCloseTo(-10);
    const right = polar(10, Math.PI / 2);
    expect(right.x).toBeCloseTo(10);
    expect(right.y).toBeCloseTo(0);
  });

  it('converts pointer offsets to clockwise angles', () => {
    expect(angleFromPoint(0, -5)).toBeCloseTo(0);
    expect(angleFromPoint(5, 0)).toBeCloseTo(Math.PI / 2);
    expect(angleFromPoint(0, 5)).toBeCloseTo(Math.PI);
    expect(angleFromPoint(-5, 0)).toBeCloseTo(-Math.PI / 2);
  });

  it('draws no wedge at 0, a full circle at 1', () => {
    expect(wedgePath(0)).toBe('');
    expect(wedgePath(1)).toContain('A66,66 0 1 1 0,66');
    expect(wedgePath(0.25)).toMatch(/^M0,0L0,-66A66,66 0 0 1 66\.00,-0\.00Z$|^M0,0L0,-66A66,66 0 0 1 66\.00,0\.00Z$/);
  });

  it('draws the over arc only above 60 minutes', () => {
    expect(overArcPath(60)).toBe('');
    expect(overArcPath(90)).toContain('A75,75');
  });

  it('points the hand to 12 at 60 and at 120', () => {
    expect(handAngle(15)).toBeCloseTo(Math.PI / 2);
    expect(handAngle(60)).toBeCloseTo(0);
    expect(handAngle(90)).toBeCloseTo(Math.PI);
  });

  it('builds 12 thick and 48 thin ticks', () => {
    const { thin, thick } = tickPaths();
    expect(thick.split('M').length - 1).toBe(12);
    expect(thin.split('M').length - 1).toBe(48);
  });
});
