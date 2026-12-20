// Project rows of the calendar summary panel (spec §15.2). Pure: no React, no DOM, no clock reads.
import type { Aggregate, ProjectTotal } from './aggregate';

/**
 * True when the range has any focus work, including the in-range part of entries that started
 * before the range (§14.1). The empty state „Brak sesji w tym okresie” (§15.2) depends on this,
 * not on `sessions`, which counts only entries starting in the range.
 */
export function hasFocusWork(totals: Pick<Aggregate, 'focusSeconds'>): boolean {
  return totals.focusSeconds > 0;
}

export interface SummaryBar {
  key: string;
  name: string;
  color: string;
  deleted: boolean;
  seconds: number;
  /** Bar length in percent of the largest project (0–100). */
  percent: number;
}

/**
 * Maps project totals (already sorted descending by `aggregate`) to bar rows.
 * Every bar is proportional to the largest project; the largest one is 100 %.
 */
export function summaryBars(byProject: readonly ProjectTotal[]): SummaryBar[] {
  const largest = byProject.reduce((max, project) => Math.max(max, project.seconds), 0);
  return byProject.map((project) => ({
    key: project.key,
    name: project.name,
    color: project.color,
    deleted: project.deleted,
    seconds: project.seconds,
    percent: largest > 0 ? (project.seconds / largest) * 100 : 0,
  }));
}
