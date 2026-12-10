import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { MAX_ENTRY_MS, type Entry } from '../domain/entry';

interface SatisfactionDb extends DBSchema {
  entries: {
    key: string;
    value: Entry;
    indexes: { start: number };
  };
}

export const DB_NAME = 'satisfaction';
const STORE = 'entries';

export interface EntriesDb {
  put(entry: Entry): Promise<void>;
  delete(id: string): Promise<void>;
  /** Entries overlapping [from, to), including ones starting up to 12 h before `from`. */
  getInRange(from: number, to: number): Promise<Entry[]>;
  findTimerEntryByStart(start: number): Promise<Entry | undefined>;
  getAll(): Promise<Entry[]>;
  /** Atomic: on any error the stored data stays unchanged. */
  replaceAll(entries: Entry[]): Promise<void>;
  snapshotProject(projectId: string, name: string, color: string): Promise<void>;
  close(): void;
}

export async function openEntriesDb(name: string = DB_NAME): Promise<EntriesDb> {
  const db: IDBPDatabase<SatisfactionDb> = await openDB<SatisfactionDb>(name, 1, {
    upgrade(database) {
      const store = database.createObjectStore(STORE, { keyPath: 'id' });
      store.createIndex('start', 'start');
    },
  });

  return {
    async put(entry) {
      await db.put(STORE, entry);
    },
    async delete(id) {
      await db.delete(STORE, id);
    },
    async getInRange(from, to) {
      const candidates = await db.getAllFromIndex(
        STORE,
        'start',
        IDBKeyRange.bound(from - MAX_ENTRY_MS, to, false, true),
      );
      return candidates.filter((e) => e.start < to && e.end > from);
    },
    async findTimerEntryByStart(start) {
      const same = await db.getAllFromIndex(STORE, 'start', IDBKeyRange.only(start));
      return same.find((e) => e.source === 'timer');
    },
    getAll() {
      return db.getAll(STORE);
    },
    async replaceAll(entries) {
      const tx = db.transaction(STORE, 'readwrite');
      try {
        await tx.store.clear();
        for (const entry of entries) {
          await tx.store.put(entry);
        }
        await tx.done;
      } catch (error) {
        try {
          tx.abort();
        } catch {
          // already finished or aborted
        }
        await tx.done.catch(() => undefined);
        throw error;
      }
    },
    async snapshotProject(projectId, name, color) {
      const tx = db.transaction(STORE, 'readwrite');
      let cursor = await tx.store.openCursor();
      while (cursor) {
        if (cursor.value.projectId === projectId) {
          await cursor.update({ ...cursor.value, projectName: name, projectColor: color });
        }
        cursor = await cursor.continue();
      }
      await tx.done;
    },
    close() {
      db.close();
    },
  };
}
