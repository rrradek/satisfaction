interface HeaderProps {
  /** Whether the cup button is shown (only in `idle`, §5). */
  showBreakButton: boolean;
  onBreakNow: () => void;
}

/** Header (§5), for now only the cup button „Zrób przerwę teraz” on the right. */
export function Header({ showBreakButton, onBreakNow }: HeaderProps) {
  if (!showBreakButton) return null;
  return (
    <header className="timer-header">
      <button
        type="button"
        className="icon-button"
        aria-label="Zrób przerwę teraz"
        title="Zrób przerwę teraz"
        onClick={onBreakNow}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 9h11v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9z" />
          <path d="M16 10.5h1.5a2.5 2.5 0 0 1 0 5H16" />
          <path d="M8 3.5v2M12 3.5v2" />
        </svg>
      </button>
    </header>
  );
}
