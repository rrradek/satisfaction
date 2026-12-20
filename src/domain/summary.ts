// Project rows of the calendar summary panel (spec §15.2). Pure: no React, no DOM, no clock reads.
import type { ProjectTotal } from './aggregate';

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
