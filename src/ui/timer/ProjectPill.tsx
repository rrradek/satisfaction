import type { Project } from '../../domain/state';

interface ProjectPillProps {
  project: Project;
  /** Only `idle` makes the pill active (§5). */
  active: boolean;
  open: boolean;
  onToggle: () => void;
}

/** Project select button (§5 item 3): color dot, name and up-down arrows (arrows only when active). */
export function ProjectPill({ project, active, open, onToggle }: ProjectPillProps) {
  return (
    <button
      type="button"
      className="project-pill"
      disabled={!active}
      aria-haspopup="listbox"
      aria-expanded={active ? open : undefined}
      onClick={onToggle}
    >
      {/* --color-on is set only in `done`, where the project color is the background. */}
      <span className="project-dot" style={{ background: `var(--color-on, ${project.color})` }} aria-hidden="true" />
      <span className="project-pill-name">{project.name}</span>
      {active ? (
        <svg className="project-pill-arrows" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 10l4-4 4 4" />
          <path d="M8 14l4 4 4-4" />
        </svg>
      ) : null}
    </button>
  );
}
