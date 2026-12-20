import { useRef, useState, type ChangeEvent } from 'react';
import {
  IMPORT_FAILED_TEXT,
  INVALID_BACKUP_TEXT,
  NOT_IDLE_TEXT,
  backupFileName,
  buildBackup,
  idleState,
  parseBackup,
  type BackupFile,
} from '../../domain/backup';
import type { AppState } from '../../domain/state';
import { getDb, type Store } from '../../store';
import { ImportDialog } from './ImportDialog';

interface BackupControlsProps {
  state: AppState;
  now: number;
  store: Pick<Store, 'dispatch' | 'notifyHistory'>;
}

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** „Eksportuj kopię” / „Importuj kopię” at the bottom of the summary panel (§16). */
export function BackupControls({ state, now, store }: BackupControlsProps) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<{ backup: BackupFile; currentCount: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const exportBackup = async (): Promise<void> => {
    setError(null);
    try {
      const db = await getDb();
      const file = buildBackup(state, await db.getAll(), now);
      download(backupFileName(now), JSON.stringify(file));
    } catch {
      setError('Nie udało się wyeksportować kopii');
    }
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null);
    let backup: BackupFile | null;
    try {
      backup = parseBackup(await file.text());
    } catch {
      backup = null;
    }
    if (backup === null) {
      setError(INVALID_BACKUP_TEXT);
      return;
    }
    if (state.phase !== 'idle') {
      setError(NOT_IDLE_TEXT);
      return;
    }
    try {
      const db = await getDb();
      setPending({ backup, currentCount: (await db.getAll()).length });
    } catch {
      setError(IMPORT_FAILED_TEXT);
    }
  };

  const confirm = async (): Promise<void> => {
    if (!pending || busy) return;
    setBusy(true);
    try {
      const db = await getDb();
      await db.replaceAll(pending.backup.entries);
      store.dispatch({ type: 'patch', patch: idleState(pending.backup.state) });
      store.notifyHistory();
    } catch {
      setError(IMPORT_FAILED_TEXT);
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  return (
    <div className="cal-backup">
      <div className="cal-backup-buttons">
        <button type="button" className="cal-backup-button" onClick={() => void exportBackup()}>
          Eksportuj kopię
        </button>
        <button type="button" className="cal-backup-button" onClick={() => input.current?.click()}>
          Importuj kopię
        </button>
        <input
          ref={input}
          type="file"
          accept=".json"
          hidden
          data-testid="backup-file"
          onChange={(e) => void onFile(e)}
        />
      </div>
      <p className="cal-backup-error" role="alert">
        {error}
      </p>
      {pending && (
        <ImportDialog
          backup={pending.backup}
          currentCount={pending.currentCount}
          busy={busy}
          onCancel={() => setPending(null)}
          onConfirm={() => void confirm()}
        />
      )}
    </div>
  );
}
