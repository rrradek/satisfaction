// SVG path geometry for the dial (spec §6). viewBox −110…110, 12 o'clock at the top, clockwise.

export const WEDGE_RADIUS = 66;
export const OVER_ARC_RADIUS = 75;
export const HAND_RADIUS = 84;

function fmt(value: number): string {
  return value.toFixed(2);
}

/** Point at `radius` and `angle` (radians clockwise from 12 o'clock). */
export function polar(radius: number, angle: number): { x: number; y: number } {
  return { x: radius * Math.sin(angle), y: -radius * Math.cos(angle) };
}

/** Pie wedge of the disc from 12 o'clock for a fraction 0–1. Full circle at 1. */
export function wedgePath(fraction: number): string {
  const r = WEDGE_RADIUS;
  if (fraction <= 0) return '';
  if (fraction >= 0.9999) {
    return `M0,${-r}A${r},${r} 0 1 1 0,${r}A${r},${r} 0 1 1 0,${-r}Z`;
  }
  const angle = fraction * 2 * Math.PI;
  const end = polar(r, angle);
  return `M0,0L0,${-r}A${r},${r} 0 ${angle > Math.PI ? 1 : 0} 1 ${fmt(end.x)},${fmt(end.y)}Z`;
}

/** Open arc on `radius` from 12 o'clock for a fraction 0–1 (capped just below a full turn). */
export function arcPath(radius: number, fraction: number): string {
  if (fraction <= 0) return '';
  const angle = Math.min(fraction, 0.9999) * 2 * Math.PI;
  const end = polar(radius, angle);
  return `M0,${-radius}A${radius},${radius} 0 ${angle > Math.PI ? 1 : 0} 1 ${fmt(end.x)},${fmt(end.y)}`;
}

/** Extra arc for minutes above 60 (§6); empty up to 60. Capped at one extra turn. */
export function overArcPath(minutes: number): string {
  if (minutes <= 60) return '';
  return arcPath(OVER_ARC_RADIUS, Math.min(minutes - 60, 60) / 60);
}

/** Angle of the hand: minutes within the hour, 60 and its multiples point to 12. */
export function handAngle(minutes: number): number {
  const fraction = minutes >= 60 ? (minutes % 60) / 60 : minutes / 60;
  return fraction * 2 * Math.PI;
}

export interface TickPaths {
  thin: string;
  thick: string;
}

/** 60 minute ticks from radius 99 inwards: 80 every 15, 86 every 5, else 92 (§6). */
export function tickPaths(): TickPaths {
  let thin = '';
  let thick = '';
  for (let i = 0; i < 60; i += 1) {
    const angle = (i * Math.PI) / 30;
    const inner = i % 15 === 0 ? 80 : i % 5 === 0 ? 86 : 92;
    const a = polar(inner, angle);
    const b = polar(99, angle);
    const segment = `M${fmt(a.x)},${fmt(a.y)}L${fmt(b.x)},${fmt(b.y)}`;
    if (i % 5 === 0) thick += segment;
    else thin += segment;
  }
  return { thin, thick };
}

/** Angle (radians clockwise from 12) of a pointer relative to the dial center. */
export function angleFromPoint(dx: number, dy: number): number {
  return Math.atan2(dx, -dy);
}
