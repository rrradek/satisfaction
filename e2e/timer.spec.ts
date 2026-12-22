import { expect, test, type Page } from '@playwright/test';

// Fixed start time; the app's tick and the reminder schedule read this faked clock.
const START = new Date('2026-12-22T10:00:00+01:00');

async function openApp(page: Page): Promise<void> {
  await page.clock.install({ time: START });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Jaki jest twój cel?' })).toBeVisible();
}

test('starting a session switches to the run phase', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Rozpocznij sesję' }).click();

  await expect(page.getByRole('heading', { name: 'Skupienie' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pauza' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Zakończ wcześniej i zapisz' })).toBeVisible();
});

test('a running session survives a reload', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Rozpocznij sesję' }).click();
  await page.clock.runFor('02:00');
  await page.reload();

  await expect(page.getByRole('heading', { name: 'Skupienie' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pauza' })).toBeVisible();
});

test('the window edge flashes with the 10-minute reminder (§10)', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Rozpocznij sesję' }).click();
  const flash = page.locator('.reminder-flash');

  await page.clock.runFor('09:50');
  await expect(flash).toHaveCount(0);

  await page.clock.runFor('00:12');
  await expect(flash).toHaveCount(1);
});

test('a session finished early shows up in the calendar', async ({ page }) => {
  await openApp(page);
  await page.getByRole('textbox').first().fill('Test E2E');
  await page.getByRole('button', { name: 'Rozpocznij sesję' }).click();
  await page.clock.runFor('05:00');
  await page.getByRole('button', { name: 'Zakończ wcześniej i zapisz' }).click();
  await expect(page.getByRole('heading', { name: 'Sesja zakończona' })).toBeVisible();

  await page.getByRole('button', { name: 'Kalendarz' }).click();
  await expect(page.getByRole('button', { name: /^10:00, Test E2E, Focus Doubler, / })).toBeVisible();
});
