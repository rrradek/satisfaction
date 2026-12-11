/** The part of a DOM element that `isSpaceBlocked` needs (keeps the helper testable without a DOM). */
export interface SpaceTarget {
  tagName: string;
  closest(selector: string): unknown;
}

const BLOCKING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A', 'FORM']);
const BLOCKING_SELECTOR = 'form, [role="slider"], [contenteditable="true"]';

/** Whether Space must be left alone: focus is in a field, button, the dial or a form (§7). */
export function isSpaceBlocked(target: SpaceTarget | null): boolean {
  if (target === null) return false;
  if (BLOCKING_TAGS.has(target.tagName.toUpperCase())) return true;
  return target.closest(BLOCKING_SELECTOR) !== null;
}

export function asSpaceTarget(target: EventTarget | null): SpaceTarget | null {
  return target instanceof Element ? target : null;
}
