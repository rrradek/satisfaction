import { useEffect, useRef } from 'react';
import { REMINDER_OPTIONS, reminderOptionLabel } from '../../domain/reminders';

export const REMINDER_LABEL = 'Przypomnienie o skupieniu';
export const REMINDER_PREVIEW = 'Odsłuchaj dźwięk misy';
export const REMINDER_NOTE = 'Gra tylko w trakcie sesji. Pomija pauzę, przerwę i ostatnie 2 minuty sesji.';

interface ReminderPopoverProps {
  remEvery: number;
  onChange: (minutes: number) => void;
  onPreview: () => void;
  /** Closes on a click outside the wrapper of the bell and the popover (its parent element) and on Esc. */
  onClose: () => void;
}

/** Bell popover (§10): interval list, sound preview and a note. */
export function ReminderPopover({ remEvery, onChange, onPreview, onClose }: ReminderPopoverProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent): void => {
      const wrapper = ref.current?.parentElement;
      if (wrapper && event.target instanceof Node && wrapper.contains(event.target)) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return (
    <div className="reminder-popover" role="dialog" aria-label={REMINDER_LABEL} ref={ref}>
      <label className="reminder-label" htmlFor="reminder-every">
        {REMINDER_LABEL}
      </label>
      <select
        id="reminder-every"
        className="reminder-select"
        value={remEvery}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {REMINDER_OPTIONS.map((minutes) => (
          <option key={minutes} value={minutes}>
            {reminderOptionLabel(minutes)}
          </option>
        ))}
      </select>
      <button type="button" className="reminder-preview" onClick={onPreview}>
        {REMINDER_PREVIEW}
      </button>
      <p className="reminder-note">{REMINDER_NOTE}</p>
    </div>
  );
}
