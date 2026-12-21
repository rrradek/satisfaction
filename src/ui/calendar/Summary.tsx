import { useMemo } from 'react';
import type { Aggregate } from '../../domain/aggregate';
import { formatWorkDuration, pluralSession } from '../../domain/format';
import { hasFocusWork, summaryBars } from '../../domain/summary';
import type { AppState } from '../../domain/state';
import type { Store } from '../../store';
import { BackupControls } from './BackupControls';
import { SyncStatus } from './SyncStatus';

interface SummaryProps {
  /** Totals of the visible range, computed by `aggregate` (§13, §15.2). */
  totals: Aggregate;
  state: AppState;
  now: number;
  store: Pick<Store, 'dispatch' | 'notifyHistory'>;
}

/** Summary panel of the calendar: totals and project bars for the visible range (§15.2, §16). */
export function Summary({ totals, state, now, store }: SummaryProps) {
  const bars = useMemo(() => summaryBars(totals.byProject), [totals.byProject]);
  const hasSessions = hasFocusWork(totals);
  const total = `Razem: ${formatWorkDuration(totals.focusSeconds)} · ${totals.sessions} ${pluralSession(totals.sessions)}`;

  return (
    <aside className="cal-summary">
      {hasSessions ? (
        <>
          <p className="cal-summary-total">{total}</p>
          <ul className="cal-summary-projects">
            {bars.map((bar) => (
              <li key={bar.key} className={bar.deleted ? 'cal-summary-project cal-summary-deleted' : 'cal-summary-project'}>
                <div className="cal-summary-row">
                  <span className="cal-summary-dot" style={{ background: bar.color }} aria-hidden="true" />
                  <span className="cal-summary-name">{bar.name}</span>
                  <span className="cal-summary-time">{formatWorkDuration(bar.seconds)}</span>
                </div>
                <div className="cal-summary-track">
                  <div className="cal-summary-bar" style={{ width: `${bar.percent}%`, background: bar.color }} />
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="cal-summary-empty">Brak sesji w tym okresie</p>
      )}
      {totals.breakSeconds > 0 && (
        <p className="cal-summary-breaks">Przerwy: {formatWorkDuration(totals.breakSeconds)}</p>
      )}
      <BackupControls state={state} now={now} store={store} />
      <SyncStatus />
    </aside>
  );
}
