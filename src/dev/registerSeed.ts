// Dev-only console helper: `await seedEntries(5000)` fills history for performance checks (§22 no. 11).
import { getDb, store } from '../store';
import { generateEntries } from './seedEntries';

declare global {
  interface Window {
    seedEntries?: (count?: number) => Promise<number>;
  }
}

export function registerSeed(): void {
  window.seedEntries = async (count = 5000): Promise<number> => {
    const projects = store.getSnapshot().state.projects;
    const entries = generateEntries(count, Date.now(), projects);
    const db = await getDb();
    for (const entry of entries) await db.put(entry);
    return entries.length;
  };
}
