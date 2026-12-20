import { useMemo, useState } from 'react';
import { aggregate } from '../../domain/aggregate';
import { liveSpan } from '../../domain/calendarLayout';
import { addDays, shiftAnchor, startOfDay, viewRange } from '../../domain/calendarRange';
import { formatCountdown } from '../../domain/format';
import { breakView } from '../../domain/phaseText';
import type { CalView } from '../../domain/state';
import { remainingMs } from '../../domain/timerMachine';
import type { Snapshot, Store } from '../../store';
import { Summary } from './Summary';
import { TimeGrid } from './TimeGrid';
import { TopBar, type LiveIndicator } from './TopBar';
import { useRangeEntries } from './useRangeEntries';

const BREAK_DOT_COLOR = '#b4b4b9';

interface CalendarScreenProps {
  snapshot: Snapshot;
  store: Pick<Store, 'dispatch' | 'subscribeHistory'>;
  onBack: () => void;
}

/** Calendar screen (§15). The month grid arrives in the next task. */
export function CalendarScreen({ snapshot, store, onBack }: CalendarScreenProps) {
  const { state, now } = snapshot;
  const [anchor, setAnchor] = useState(() => startOfDay(new Date(now)));

  let live: LiveIndicator | null = null;
  if (state.phase === 'run') {
    const project = state.projects.find((p) => p.id === state.pid) ?? state.projects[0];
    live = { color: project.color, time: formatCountdown(remainingMs(state, now)) };
  } else if (state.phase === 'break') {
    live = { color: BREAK_DOT_COLOR, time: breakView(state, now).time };
  }

  const range = viewRange(state.calView, anchor);
  const rangeFrom = range.from.getTime();
  const rangeTo = addDays(range.to, 1).getTime();
  const entries = useRangeEntries(store, rangeFrom, rangeTo);
  const totals = useMemo(
    () => aggregate(entries, rangeFrom, rangeTo, state.projects),
    [entries, rangeFrom, rangeTo, state.projects],
  );
  const todayStart = startOfDay(new Date(now)).getTime();

  const setView =(calView: CalView): void => store.dispatch({ type: 'patch', patch: { calView } });

  return (
    <div className="calendar">
      <TopBar
        view={state.calView}
        anchor={anchor}
        live={live}
        onBack={onBack}
        onViewChange={setView}
        onPrev={() => setAnchor(shiftAnchor(state.calView, anchor, -1))}
        onToday={() => setAnchor(startOfDay(new Date(now)))}
        onNext={() => setAnchor(shiftAnchor(state.calView, anchor, 1))}
        onAdd={() => undefined}
      />
      <div className="cal-body">
        {state.calView !== 'month' && (
          <TimeGrid
            view={state.calView}
            anchor={anchor}
            entries={entries}
            projects={state.projects}
            todayStart={todayStart}
            now={now}
            live={liveSpan(state, now)}
            onOpenTimer={onBack}
          />
        )}
        <Summary totals={totals} />
      </div>
    </div>
  );
}
