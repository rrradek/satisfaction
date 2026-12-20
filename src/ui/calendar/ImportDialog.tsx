import { useEffect, useRef } from 'react';
import { importConfirmText, type BackupFile } from '../../domain/backup';

interface ImportDialogProps {
  backup: BackupFile;
  currentCount: number;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Confirmation before the backup replaces all current data (§16 step 4). */
export function ImportDialog({ backup, currentCount, busy, onCancel, onConfirm }: ImportDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open && typeof dialog.showModal === 'function') dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className="entry-dialog"
      aria-labelledby="import-dialog-text"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <div className="entry-form">
        <p id="import-dialog-text" className="import-text">
          {importConfirmText(currentCount, backup)}
        </p>
        <div className="entry-actions">
          <span className="entry-spacer" />
          <button type="button" className="cal-button" onClick={onCancel}>
            Anuluj
          </button>
          <button type="button" className="cal-button entry-save" disabled={busy} onClick={onConfirm}>
            Zastąp dane
          </button>
        </div>
      </div>
    </dialog>
  );
}
