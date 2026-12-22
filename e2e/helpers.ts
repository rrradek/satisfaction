import { expect, type Locator, type Page } from '@playwright/test';

/** Fixed start time of every test: Tuesday 22 Dec 2026, 10:00 in Warsaw. */
export const START = new Date('2026-12-22T10:00:00+01:00');

/** Opens the app on the idle screen with the faked clock set to START. */
export async function openApp(page: Page): Promise<void> {
  await page.clock.install({ time: START });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Jaki jest twój cel?' })).toBeVisible();
}

/** Starts a focus session (default 45 min, project „Focus Doubler”) with the given intent. */
export async function startSession(page: Page, intent: string): Promise<void> {
  await page.getByRole('textbox').first().fill(intent);
  await page.getByRole('button', { name: 'Rozpocznij sesję' }).click();
  // In the run phase the heading shows the intent.
  await expect(page.getByRole('heading', { name: intent })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pauza' })).toBeVisible();
}

/** A calendar block by its screen-reader label, e.g. „10:00, Pisanie, Focus Doubler, 45 min”. */
export function block(page: Page, label: string): Locator {
  return page.getByRole('button', { name: label, exact: true });
}
