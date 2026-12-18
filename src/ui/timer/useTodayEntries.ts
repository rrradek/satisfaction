import { useEffect, useState } from 'react';
import { localDayRange } from '../../domain/aggregate';
import type { Entry } from '../../domain/entry';
import { getDb, type Store } from '../../store';

/**
 * Entries of the local day containing `now` (§13). Reloads when the day changes
 * (midnight) and after every history write.
 */
export function useTodayEntries(store: Pick<Store, 'subscribeHistory'>, now: number): Entry[] {
  const [entries, setEntries] = useState<Entry[]>([]);
  const dayFrom = localDayRange(now).from;

  useEffect(() => {
    let cancelled = false;
    const load = (): void => {
      const { from, to } = localDayRange(dayFrom);
      getDb()
        .then((db) => db.getInRange(from, to))
        .then((found) => {
          if (!cancelled) setEntries(found);
        })
        .catch(() => undefined);
    };
    load();
    const unsubscribe = store.subscribeHistory(load);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [store, dayFrom]);

  return entries;
}
