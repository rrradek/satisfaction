import { expect, test } from '@playwright/test';
import { block, openApp, startSession } from './helpers';

// Core paths: the work time is recorded and shows up in the calendar. These must never break.

test('a session that runs to its end is saved and shown in the calendar', async ({ page }) => {
  await openApp(page);
  await startSession(page, 'Pisanie');

  await page.clock.runFor('45:01');
  await expect(page.getByRole('heading', { name: 'Sesja zakończona' })).toBeVisible();

  await page.getByRole('button', { name: 'Kalendarz' }).click();
  await expect(block(page, '10:00, Pisanie, Focus Doubler, 45 min')).toBeVisible();
});

test('a break after a session is saved as a break', async ({ page }) => {
  await openApp(page);
  await startSession(page, 'Pisanie');
  await page.clock.runFor('45:01');
  await page.getByRole('button', { name: 'Przerwa 5 min' }).click();
  await expect(page.getByRole('heading', { name: 'Przerwa' })).toBeVisible();

  await page.clock.runFor('05:00');
  await page.getByRole('button', { name: 'Zacznij nową sesję' }).click();
  await expect(page.getByRole('heading', { name: 'Jaki jest twój cel?' })).toBeVisible();

  await page.getByRole('button', { name: 'Kalendarz' }).click();
  await expect(block(page, '10:00, Pisanie, Focus Doubler, 45 min')).toBeVisible();
  await expect(block(page, 'Przerwa, 10:45, 5 min')).toBeVisible();
});

test('a pause does not count as work time', async ({ page }) => {
  await openApp(page);
  await startSession(page, 'Pisanie');

  await page.clock.runFor('05:00');
  await page.getByRole('button', { name: 'Pauza' }).click();
  await page.clock.runFor('10:00');
  await page.getByRole('button', { name: 'Wznów' }).click();
  await page.clock.runFor('05:00');
  await page.getByRole('button', { name: 'Zakończ wcześniej i zapisz' }).click();

  await page.getByRole('button', { name: 'Kalendarz' }).click();
  await expect(block(page, '10:00, Pisanie, Focus Doubler, 10 min')).toBeVisible();
});

test('a running session survives a reload', async ({ page }) => {
  await openApp(page);
  await startSession(page, 'Pisanie');
  await page.clock.runFor('02:00');
  await page.reload();

  await expect(page.getByRole('heading', { name: 'Pisanie' })).toBeVisible();
  await page.clock.runFor('43:01');
  await expect(page.getByRole('heading', { name: 'Sesja zakończona' })).toBeVisible();
});

test('an entry added by hand can be edited in the calendar', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Kalendarz' }).click();

  await page.getByRole('button', { name: 'Dodaj wpis' }).click();
  await page.getByLabel('Intencja').fill('Rano');
  await page.getByLabel('Start').fill('08:00');
  await page.getByLabel('Koniec').fill('09:30');
  await page.getByRole('button', { name: 'Zapisz' }).click();
  await expect(block(page, '08:00, Rano, Focus Doubler, 1 h 30 min')).toBeVisible();

  await block(page, '08:00, Rano, Focus Doubler, 1 h 30 min').click();
  await page.getByLabel('Koniec').fill('09:00');
  await page.getByRole('button', { name: 'Zapisz' }).click();
  await expect(block(page, '08:00, Rano, Focus Doubler, 1 h 00 min')).toBeVisible();
});
