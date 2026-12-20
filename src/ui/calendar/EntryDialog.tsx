import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  buildEntry,
  defaultEntryFields,
  entryToFields,
  validateEntry,
  type EntryFields,
} from '../../domain/entries';
import type { Entry, EntryKind } from '../../domain/entry';
import type { AppState } from '../../domain/state';
import { getDb, type Store } from '../../store';

const DELETE_CONFIRM_MS = 3000;
const SAVE_FAILED = 'Nie udało się zapisać';

interface EntryDialogProps {
  /** Entry being edited; undefined for „Nowy wpis”. */
  entry?: Entry;
  /** Any timestamp in the viewed day (defaults of „+”); null means today. */
  viewedDay: number | null;
  state: AppState;
  now: number;
  store: Pick<Store, 'notifyHistory'>;
  onClose: () => void;
}

function title(entry: Entry | undefined): string {
  if (!entry) return 'Nowy wpis';
  return entry.kind === 'break' ? 'Edytuj przerwę' : 'Edytuj sesję';
}

/** Add/edit/delete dialog for one entry (§15.4). */
export function EntryDialog({ entry, viewedDay, state, now, store, onClose }: EntryDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [fields, setFields] = useState<EntryFields>(() =>
    entry ? entryToFields(entry) : defaultEntryFields(viewedDay, now, state.pid),
  );
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open && typeof dialog.showModal === 'function') dialog.showModal();
  }, []);

  useEffect(() => {
    if (!confirmDelete) return undefined;
    const timer = setTimeout(() => setConfirmDelete(false), DELETE_CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [confirmDelete]);

  const kind: EntryKind = entry ? entry.kind : fields.kind;
  const set = (patch: Partial<EntryFields>): void => {
    setFields((f) => ({ ...f, ...patch }));
    setError(null);
  };

  const orphan =
    entry && entry.kind === 'focus' && !state.projects.some((p) => p.id === entry.projectId) ? entry : null;
  const selected = state.projects.find((p) => p.id === fields.projectId);
  const dotColor = selected?.color ?? orphan?.projectColor ?? 'transparent';

  const save = async (): Promise<void> => {
    if (busy) return;
    const built = buildEntry(fields, state.projects, now, entry ? entry.id : crypto.randomUUID(), entry);
    if (!built) return;
    setBusy(true);
    try {
      const db = await getDb();
      const message = validateEntry(built, { entries: await db.getAll(), state, now });
      if (message !== null) {
        setError(message);
        return;
      }
      await db.put(built);
      store.notifyHistory();
      onClose();
    } catch {
      setError(SAVE_FAILED);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (): Promise<void> => {
    if (!entry || busy) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    try {
      const db = await getDb();
      await db.delete(entry.id);
      store.notifyHistory();
      onClose();
    } catch {
      setError(SAVE_FAILED);
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (event: FormEvent): void => {
    event.preventDefault();
    void save();
  };

  return (
    <dialog
      ref={ref}
      className="entry-dialog"
      aria-labelledby="entry-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <form className="entry-form" onSubmit={onSubmit}>
        <h2 id="entry-dialog-title" className="entry-title">
          {title(entry)}
        </h2>
        {!entry && (
          <div className="entry-field">
            <label htmlFor="entry-kind">Rodzaj</label>
            <select
              id="entry-kind"
              value={fields.kind}
              onChange={(e) => set({ kind: e.target.value === 'break' ? 'break' : 'focus' })}
            >
              <option value="focus">Sesja</option>
              <option value="break">Przerwa</option>
            </select>
          </div>
        )}
        {kind === 'focus' && (
          <>
            <div className="entry-field">
              <label htmlFor="entry-project">Projekt</label>
              <div className="entry-project">
                <span className="entry-dot" style={{ backgroundColor: dotColor }} aria-hidden="true" />
                <select
                  id="entry-project"
                  value={fields.projectId ?? ''}
                  onChange={(e) => set({ projectId: e.target.value })}
                >
                  {state.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                  {orphan && (
                    <option value={orphan.projectId ?? ''}>{orphan.projectName} (usunięty)</option>
                  )}
                </select>
              </div>
            </div>
            <div className="entry-field">
              <label htmlFor="entry-intent">Intencja</label>
              <input
                id="entry-intent"
                type="text"
                placeholder="Intencja"
                maxLength={80}
                value={fields.intent}
                onChange={(e) => set({ intent: e.target.value })}
              />
            </div>
          </>
        )}
        <div className="entry-row">
          <div className="entry-field">
            <label htmlFor="entry-date">Data</label>
            <input
              id="entry-date"
              type="date"
              required
              value={fields.date}
              onChange={(e) => set({ date: e.target.value })}
            />
          </div>
          <div className="entry-field">
            <label htmlFor="entry-start">Start</label>
            <input
              id="entry-start"
              type="time"
              required
              value={fields.start}
              onChange={(e) => set({ start: e.target.value })}
            />
          </div>
          <div className="entry-field">
            <label htmlFor="entry-end">Koniec</label>
            <input
              id="entry-end"
              type="time"
              required
              value={fields.end}
              onChange={(e) => set({ end: e.target.value })}
            />
          </div>
        </div>
        <p className="entry-error" role="alert">
          {error}
        </p>
        <div className="entry-actions">
          {entry && (
            <button type="button" className="cal-button entry-delete" onClick={() => void remove()}>
              {confirmDelete ? 'Kliknij jeszcze raz, by usunąć' : 'Usuń'}
            </button>
          )}
          <span className="entry-spacer" />
          <button type="button" className="cal-button" onClick={onClose}>
            Anuluj
          </button>
          <button type="submit" className="cal-button entry-save" disabled={busy}>
            Zapisz
          </button>
        </div>
      </form>
    </dialog>
  );
}
