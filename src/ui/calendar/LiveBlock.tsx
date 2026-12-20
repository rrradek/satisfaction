import type { CSSProperties } from 'react';
import { stripeGeometry, type Block, type LiveSpan } from '../../domain/calendarLayout';
import { EntryBlock } from './EntryBlock';

interface LiveBlockProps {
  span: LiveSpan;
  /** Solid part of the span inside this day, if any. */
  block: Block | undefined;
  day: Date;
  pxPerHour: number;
  columnWidth: number;
  onOpen: () => void;
}

/** Running session or break in one day column: solid up to now, striped (45%) to the expected end (§15.2). */
export function LiveBlock({ span, block, day, pxPerHour, columnWidth, onOpen }: LiveBlockProps) {
  const stripe = stripeGeometry(span, day, pxPerHour);
  const isBreak = span.entry.kind === 'break';
  const style: CSSProperties | undefined = stripe
    ? {
        top: stripe.top,
        height: stripe.height,
        ...(isBreak ? null : { '--stripe-color': span.entry.projectColor }),
      }
    : undefined;
  return (
    <>
      {block && <EntryBlock block={block} columnWidth={columnWidth} onOpen={onOpen} />}
      {stripe && (
        <div
          className={isBreak ? 'cal-stripe cal-stripe-break' : 'cal-stripe'}
          style={style}
          aria-hidden="true"
          onClick={onOpen}
        />
      )}
    </>
  );
}
