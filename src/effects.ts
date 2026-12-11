import type { Effects } from './domain/timerMachine';
import type { EntriesDb } from './storage/entriesDb';

export const SAVE_ERROR_TEXT = 'Nie udało się zapisać sesji';
export const AUTO_SAVE_TEXT = 'Sesja zapisana automatycznie po godzinie pauzy';

export interface EffectResult {
  /** Id of the entry stored for `addEntry` (an existing entry with the same `start` wins). */
  entryId?: string;
}

export type EffectRunner = (effects: Effects) => Promise<EffectResult>;

/** Executes history writes. Rejects when IndexedDB fails. De-duplicates timer entries by `start`. */
export function createEffectRunner(getDb: () => Promise<EntriesDb>): EffectRunner {
  return async (effects) => {
    const db = await getDb();
    const result: EffectResult = {};
    if (effects.deleteEntryId !== undefined) await db.delete(effects.deleteEntryId);
    if (effects.addEntry !== undefined) {
      const existing = await db.findTimerEntryByStart(effects.addEntry.start);
      if (existing === undefined) {
        await db.put(effects.addEntry);
        result.entryId = effects.addEntry.id;
      } else {
        result.entryId = existing.id;
      }
    }
    return result;
  };
}
