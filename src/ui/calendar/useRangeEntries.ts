import { useEffect, useState } from 'react';
import type { Entry } from '../../domain/entry';
import { getDb, type Store } from '../../store';

/** Entries overlapping [from, to) (ms epoch). Reloads after every history write (§14.2). */
export function useRangeEntries(
  store: Pick<Store, 'subscribeHistory'>,
  from: number,
  to: number,
): Entry[] {
  const [entries, setEntries] = useState<Entry[]>([]);

  useEffect(() => {
    let cancelled = false;
    const load = (): void => {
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
  }, [store, from, to]);

  return entries;
}
