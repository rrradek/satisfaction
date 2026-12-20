import type { CSSProperties } from 'react';
import { blockVisibility, type Block } from '../../domain/calendarLayout';
import { colorOn, formatTimeOfDay, formatWorkDuration } from '../../domain/format';

interface EntryBlockProps {
  block: Block;
  columnWidth: number;
  /** Set for the running session or break: the block opens the timer instead of an editor (§15.2). */
  onOpen?: () => void;
}

function intentOf(block: Block): string {
  return block.entry.intent === '' ? 'Skupienie' : block.entry.intent;
}

/** Text of the block for screen readers; keeps what is hidden visually (§15.2). */
function blockLabel(block: Block): string {
  const time = formatTimeOfDay(block.from);
  const duration = formatWorkDuration(block.seconds);
  if (block.entry.kind === 'break') return `Przerwa, ${time}, ${duration}`;
  return `${time}, ${intentOf(block)}, ${block.name}, ${duration}`;
}

/** One session or break block of the grid (§15.2). */
export function EntryBlock({ block, columnWidth, onOpen }: EntryBlockProps) {
  const isBreak = block.entry.kind === 'break';
  const { lines, duration } = blockVisibility(block.entry.kind, block.height, columnWidth);
  const style: CSSProperties = { top: block.top, height: block.height };
  if (!isBreak) {
    style.background = block.color;
    style.color = colorOn(block.color);
  }
  const durationText = formatWorkDuration(block.seconds);

  return (
    <div
      className={`${isBreak ? 'cal-block cal-block-break' : 'cal-block'}${onOpen ? ' cal-block-live' : ''}`}
      style={style}
      role={onOpen ? 'button' : 'group'}
      tabIndex={onOpen ? 0 : undefined}
      aria-label={blockLabel(block)}
      onClick={onOpen}
      onKeyDown={
        onOpen
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onOpen();
              }
            }
          : undefined
      }
    >
      {isBreak ? (
        lines > 0 && (
          <div className="cal-block-line" aria-hidden="true">
            <span>Przerwa</span>
            {duration && <span className="cal-block-len">{durationText}</span>}
          </div>
        )
      ) : (
        <>
          {lines >= 1 && (
            <div className="cal-block-line cal-block-time" aria-hidden="true">
              {formatTimeOfDay(block.from)}
            </div>
          )}
          {lines >= 2 && (
            <div className="cal-block-line" aria-hidden="true">
              {intentOf(block)}
            </div>
          )}
          {lines >= 3 && (
            <div className="cal-block-line cal-block-project" aria-hidden="true">
              {block.name}
            </div>
          )}
          {duration && (
            <span className="cal-block-duration" aria-hidden="true">
              {durationText}
            </span>
          )}
        </>
      )}
    </div>
  );
}
