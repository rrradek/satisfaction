import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { ProjectRef } from '../../domain/aggregate';
import { hourPx, layoutDays } from '../../domain/calendarLayout';
import { viewRange } from '../../domain/calendarRange';
import type { Entry } from '../../domain/entry';
import { formatWeekdayHeader } from '../../domain/format';
import type { CalView } from '../../domain/state';
import { EntryBlock } from './EntryBlock';

interface TimeGridProps {
  view: Exclude<CalView, 'month'>;
  anchor: Date;
  entries: readonly Entry[];
  projects: readonly ProjectRef[];
  /** Start of the local day containing "now" (ms epoch), for highlighting today. */
  todayStart: number;
}

const HOURS = Array.from({ length: 24 }, (_, h) => h);

function hourLabel(h: number): string {
  return `${String(h).padStart(2, '0')}:00`;
}

/** Day and week grid: hour axis, hour lines, day headers and entry blocks (§15.2). */
export function TimeGrid({ view, anchor, entries, projects, todayStart }: TimeGridProps) {
  const pxPerHour = hourPx(view);
  const dayCount = view === 'day' ? 1 : 7;
  const firstDay = viewRange(view, anchor).from;
  const firstMs = firstDay.getTime();
  const columns = useMemo(
    () => layoutDays(entries, new Date(firstMs), dayCount, pxPerHour, projects),
    [entries, firstMs, dayCount, pxPerHour, projects],
  );

  const bodyRef = useRef<HTMLDivElement>(null);
  const [columnWidth, setColumnWidth] = useState(Number.POSITIVE_INFINITY);
  useLayoutEffect(() => {
    const first = bodyRef.current?.querySelector('.cal-col');
    if (!first || typeof ResizeObserver === 'undefined') return undefined;
    const measure = (): void => setColumnWidth(first.getBoundingClientRect().width);
    const observer = new ResizeObserver(measure);
    observer.observe(first);
    measure();
    return () => observer.disconnect();
  }, [dayCount, firstMs]);

  const style = { '--hour-px': `${pxPerHour}px`, '--day-count': dayCount } as CSSProperties;

  return (
    <div className="cal-grid-scroll">
      <div className="cal-grid" style={style}>
        <div className="cal-grid-head">
          <div />
          {columns.map(({ day }) => (
            <div
              key={day.getTime()}
              className={day.getTime() === todayStart ? 'cal-col-head cal-today' : 'cal-col-head'}
            >
              {formatWeekdayHeader(day)}
            </div>
          ))}
        </div>
        <div className="cal-grid-body" ref={bodyRef}>
          <div className="cal-axis">
            {HOURS.map((h) => (
              <div key={h} className="cal-axis-label" style={{ top: h * pxPerHour }}>
                {hourLabel(h)}
              </div>
            ))}
          </div>
          {columns.map(({ day, blocks }) => (
            <div
              key={day.getTime()}
              className={day.getTime() === todayStart ? 'cal-col cal-today' : 'cal-col'}
            >
              {blocks.map((block) => (
                <EntryBlock
                  key={`${block.entry.id}-${block.from}`}
                  block={block}
                  columnWidth={columnWidth}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
