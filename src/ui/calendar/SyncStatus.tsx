import { useSyncExternalStore } from 'react';
import { formatTimeOfDay } from '../../domain/format';
import { syncStatusText } from '../../domain/sessionLog';
import { sessionSync } from '../../store';

/** Status of the session log under the backup buttons; absent when the log is off (§24.6). */
export function SyncStatus() {
  const queue = useSyncExternalStore(sessionSync.subscribe, sessionSync.getSnapshot);
  if (queue === null) return null;
  return <p className="cal-summary-sync">{syncStatusText(queue, formatTimeOfDay)}</p>;
}
