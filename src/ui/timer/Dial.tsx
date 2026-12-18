import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { MAX_MINUTES, MIN_MINUTES } from '../../domain/idle';
import {
  HAND_RADIUS,
  WEDGE_RADIUS,
  angleFromPoint,
  handAngle,
  overArcPath,
  polar,
  tickPaths,
  wedgePath,
} from './dialGeometry';

const TICKS = tickPaths();

interface DialProps {
  /** Session length in minutes, may be fractional (live countdown to a locked end). */
  minutes: number;
  /** Project color (§6). */
  color: string;
  /** Minutes for the arc above 60 min; defaults to `minutes` (overtime in `done`, §11). */
  arcMinutes?: number;
  /** Hand with glow and hub; off in `done` (§11). */
  hand?: boolean;
  /** Accessible label of the read-only dial. */
  label?: string;
  /** Dragging and keys are off outside `idle` (§9). */
  readOnly?: boolean;
  onDrag?: (angle: number) => void;
  onStep?: (delta: 1 | -1) => void;
}

/** Dial of the idle phase (§6, §7): ticks, wedge, arc above 60 min, hand with glow. */
export function Dial({
  minutes,
  color,
  arcMinutes = minutes,
  hand: showHand = true,
  label = 'Pozostały czas sesji',
  readOnly = false,
  onDrag,
  onStep,
}: DialProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);

  const drag = (event: PointerEvent<SVGSVGElement>): void => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    onDrag?.(angleFromPoint(dx, dy));
  };

  const onPointerDown = (event: PointerEvent<SVGSVGElement>): void => {
    dragging.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus();
    drag(event);
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>): void => {
    if (dragging.current) drag(event);
  };

  const onPointerEnd = (event: PointerEvent<SVGSVGElement>): void => {
    dragging.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>): void => {
    if (event.key === 'ArrowUp' || event.key === 'ArrowRight') {
      event.preventDefault();
      onStep?.(1);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') {
      event.preventDefault();
      onStep?.(-1);
    }
  };

  const hand = polar(HAND_RADIUS, handAngle(minutes));
  const fraction = Math.min(minutes, 60) / 60;

  return (
    <svg
      ref={svgRef}
      className={readOnly ? 'dial dial-static' : 'dial'}
      viewBox="-110 -110 220 220"
      {...(readOnly
        ? { role: 'img', 'aria-label': label }
        : {
            role: 'slider',
            tabIndex: 0,
            'aria-label': 'Długość sesji w minutach',
            'aria-valuemin': MIN_MINUTES,
            'aria-valuemax': MAX_MINUTES,
            'aria-valuenow': Math.round(minutes),
            onPointerDown,
            onPointerMove,
            onPointerUp: onPointerEnd,
            onPointerCancel: onPointerEnd,
            onKeyDown,
          })}
    >
      <path d={TICKS.thin} stroke="var(--color-dial-ticks)" strokeWidth={1.5} strokeLinecap="round" fill="none" />
      <path d={TICKS.thick} stroke="var(--color-dial-ticks)" strokeWidth={2.6} strokeLinecap="round" fill="none" />
      <circle r={WEDGE_RADIUS} fill={color} opacity={0.2} />
      <path d={wedgePath(fraction)} fill={color} />
      <path d={overArcPath(arcMinutes)} fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" />
      {showHand ? (
        <>
          <line x1={0} y1={0} x2={hand.x} y2={hand.y} stroke={color} strokeWidth={13} strokeLinecap="round" opacity={0.22} />
          <line x1={0} y1={0} x2={hand.x} y2={hand.y} stroke={color} strokeWidth={4.5} strokeLinecap="round" />
          <circle r={15.5} fill="#fff" opacity={0.28} />
          <circle r={10.5} fill="#ddd7d7" />
        </>
      ) : null}
    </svg>
  );
}
