import { useMemo } from 'react';
import type { ProjectRef } from '../../domain/aggregate';
import { viewRange } from '../../domain/calendarRange';
import type { Entry } from '../../domain/entry';
import { formatWeekdayHeader, formatWorkDuration } from '../../domain/format';
import { buildMonthCells } from '../../domain/monthGrid';

interface MonthGridProps {
  anchor: Date;
  entries: readonly Entry[];
  projects: readonly ProjectRef[];
  todayStart: number;
  onOpenDay: (date: Date) => void;
}

/** Month view (§15.3): weeks from Monday, daily totals and a project color bar. */
export function MonthGrid({ anchor, entries, projects, todayStart, onOpenDay }: MonthGridProps) {
  const cells = useMemo(
    () => buildMonthCells(entries, viewRange('month', anchor), anchor, projects, todayStart),
    [entries, anchor, projects, todayStart],
  );
  return (
    <div className="cal-month">
      <div className="cal-month-head">
        {cells.slice(0, 7).map((cell) => (
          <div key={cell.start}>{formatWeekdayHeader(cell.date).split(' ')[0]}</div>
        ))}
      </div>
      <div className="cal-month-grid">
        {cells.map((cell) => (
          <button
            key={cell.start}
            type="button"
            className={`cal-month-cell${cell.inMonth ? '' : ' cal-month-out'}${cell.isToday ? ' cal-month-today' : ''}`}
            onClick={() => onOpenDay(cell.date)}
          >
            <span className="cal-month-num">{cell.date.getDate()}</span>
            {cell.seconds > 0 && (
              <>
                <span className="cal-month-total">{formatWorkDuration(cell.seconds)}</span>
                <span className="cal-month-bar">
                  {cell.segments.map((segment) => (
                    <span
                      key={segment.key}
                      style={{ width: `${segment.percent}%`, background: segment.color }}
                    />
                  ))}
                </span>
              </>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
