import { useState } from 'react';
import { shiftAnchor, startOfDay } from '../../domain/calendarRange';
import { formatCountdown } from '../../domain/format';
import { breakView } from '../../domain/phaseText';
import type { CalView } from '../../domain/state';
import { remainingMs } from '../../domain/timerMachine';
import type { Snapshot, Store } from '../../store';
import { TopBar, type LiveIndicator } from './TopBar';

const BREAK_DOT_COLOR = '#b4b4b9';

interface CalendarScreenProps {
  snapshot: Snapshot;
  store: Pick<Store, 'dispatch'>;
  onBack: () => void;
}

/** Calendar screen (§15). The grids and the summary arrive in the next tasks. */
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

  const setView = (calView: CalView): void => store.dispatch({ type: 'patch', patch: { calView } });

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
    </div>
  );
}
