import { useEffect, useRef, useState } from 'react';
import { colorOn } from '../../domain/format';
import {
  PROJECT_COLORS,
  PROJECT_NAME_MAX_LENGTH,
  canAddProject,
  canDeleteProject,
  firstFreeColor,
  isProjectNameValid,
  takenColors,
} from '../../domain/projects';
import type { Project } from '../../domain/state';
import type { Store } from '../../store';

interface ProjectMenuProps {
  projects: readonly Project[];
  selectedId: string;
  store: Pick<Store, 'dispatch'>;
  newId: () => string;
  onClose: () => void;
}

/** `null` = list, `'new'` = new project form, otherwise the id of the edited project. */
type FormTarget = string | null;

/** Project menu with the project form (§8). Closes on outside click and Esc. */
export function ProjectMenu({ projects, selectedId, store, newId, onClose }: ProjectMenuProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<FormTarget>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState('');

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    const onPointer = (event: PointerEvent): void => {
      const { target: hit } = event;
      if (!(hit instanceof Element) || rootRef.current?.contains(hit)) return;
      // The pill toggles the menu itself; closing here too would reopen it.
      if (hit.closest('.project-pill') !== null) return;
      onClose();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [onClose]);

  const openNew = (): void => {
    setName('');
    setColor(firstFreeColor(projects) ?? '');
    setTarget('new');
  };
  const openEdit = (project: Project): void => {
    setName(project.name);
    setColor(project.color);
    setTarget(project.id);
  };

  if (target !== null) {
    const editId = target === 'new' ? undefined : target;
    const taken = takenColors(projects, editId);
    const canSave = isProjectNameValid(name) && color !== '' && !taken.has(color);
    const save = (): void => {
      if (!canSave) return;
      store.dispatch({ type: 'saveProject', id: editId ?? newId(), name, color });
      onClose();
    };
    return (
      <div className="project-menu" ref={rootRef}>
        <form
          className="project-form"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <p className="project-form-label">{editId === undefined ? 'Nowy projekt' : 'Edytuj projekt'}</p>
          <input
            className="project-name-input"
            aria-label="Nazwa projektu"
            placeholder="Nazwa projektu"
            maxLength={PROJECT_NAME_MAX_LENGTH}
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <div className="project-swatches">
            {PROJECT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={`project-swatch${c === color ? ' selected' : ''}`}
                style={{ background: c, color: colorOn(c) }}
                disabled={taken.has(c)}
                aria-label={c}
                aria-pressed={c === color}
                onClick={() => setColor(c)}
              >
                {c === color ? (
                  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                ) : null}
              </button>
            ))}
          </div>
          <div className="project-form-actions">
            {editId !== undefined && canDeleteProject(projects) ? (
              <button
                type="button"
                className="project-delete"
                onClick={() => {
                  store.dispatch({ type: 'deleteProject', id: editId });
                  onClose();
                }}
              >
                Usuń
              </button>
            ) : null}
            <button type="button" className="project-cancel" onClick={() => setTarget(null)}>
              Anuluj
            </button>
            <button type="submit" className="project-save" disabled={!canSave}>
              Zapisz
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="project-menu" ref={rootRef}>
      <ul className="project-list" role="listbox" aria-label="Projekty">
        {projects.map((project) => {
          const selected = project.id === selectedId;
          return (
            <li key={project.id} className={`project-row${selected ? ' selected' : ''}`}>
              <button
                type="button"
                role="option"
                aria-selected={selected}
                className="project-row-main"
                onClick={() => {
                  store.dispatch({ type: 'selectProject', id: project.id });
                  onClose();
                }}
              >
                <span className="project-check" aria-hidden="true">
                  {selected ? '✓' : ''}
                </span>
                <span className="project-dot" style={{ background: project.color }} aria-hidden="true" />
                <span className="project-row-name">{project.name}</span>
              </button>
              <button
                type="button"
                className="project-edit"
                aria-label={`Edytuj projekt ${project.name}`}
                onClick={() => openEdit(project)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19l-4 1z" />
                </svg>
              </button>
            </li>
          );
        })}
      </ul>
      {canAddProject(projects) ? (
        <button type="button" className="project-new" onClick={openNew}>
          + Nowy projekt
        </button>
      ) : (
        <p className="project-max">Maksymalnie 7 projektów</p>
      )}
    </div>
  );
}
