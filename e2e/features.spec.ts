import { expect, test } from '@playwright/test';
import { openApp, startSession } from './helpers';

// One test per UI-visible feature, added with the feature (CLAUDE.md, spec §21).

test('the window edge flashes with the 10-minute reminder (§10, 1.1.3)', async ({ page }) => {
  await openApp(page);
  await startSession(page, 'Pisanie');
  const flash = page.locator('.reminder-flash');

  await page.clock.runFor('09:50');
  await expect(flash).toHaveCount(0);

  await page.clock.runFor('00:12');
  await expect(flash).toHaveCount(1);
});

// Reminder glow (§10, 1.1.3). CSS animations run in real time, `page.clock` does not move them.

const FLASH = '.reminder-flash';

test('the reminder glow is a 4 s soft glow that is removed after it ends (§10, 1.1.3)', async ({ page }) => {
  await openApp(page);
  await startSession(page, 'Pisanie');
  await page.clock.runFor('10:01');
  const flash = page.locator(FLASH);
  await expect(flash).toHaveCount(1);

  const glow = "document.querySelector('.reminder-flash')";
  const active = await page.evaluate(`${glow}.getAnimations()[0].effect.getComputedTiming().endTime`);
  const shadow = await page.evaluate(`getComputedStyle(${glow}).boxShadow`);
  expect(active).toBe(4000);
  expect(shadow).toContain('inset');
  expect(shadow).toContain('110px');

  await page.waitForTimeout(3000);
  await expect(flash).toHaveCount(1);
  await expect(flash).toHaveCount(0, { timeout: 5000 });
});

test('the reminder glow disappears at once on pause and does not return on resume (§10, 1.1.3)', async ({ page }) => {
  await openApp(page);
  await startSession(page, 'Pisanie');
  await page.clock.runFor('10:01');
  await expect(page.locator(FLASH)).toHaveCount(1);

  await page.getByRole('button', { name: 'Pauza' }).click();
  await expect(page.locator(FLASH)).toHaveCount(0);

  await page.clock.runFor('00:30');
  await page.getByRole('button', { name: 'Wznów' }).click();
  await page.clock.runFor('00:03');
  await expect(page.locator(FLASH)).toHaveCount(0);
});

test('the reminder glow does not start in a hidden window nor appear on return (§10, 1.1.3)', async ({ page }) => {
  await openApp(page);
  await startSession(page, 'Pisanie');
  const setVisibility = (value: 'hidden' | 'visible'): Promise<void> =>
    page.evaluate(`(() => {
      Object.defineProperty(document, 'visibilityState', { value: '${value}', configurable: true });
      Object.defineProperty(document, 'hidden', { value: ${value === 'hidden'}, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    })()`);

  await page.clock.runFor('09:50');
  await setVisibility('hidden');
  await page.clock.runFor('00:12');
  await expect(page.locator(FLASH)).toHaveCount(0);

  await page.clock.runFor('00:20');
  await setVisibility('visible');
  await page.clock.runFor('00:03');
  await expect(page.locator(FLASH)).toHaveCount(0);
});

test('the reminder glow does not start on return to a window hidden without ticks (§10, 1.1.3)', async ({ page }) => {
  await openApp(page);
  await startSession(page, 'Pisanie');
  await page.clock.runFor('09:59');
  // The installed clock keeps flowing in real time; pause it so no tick runs while hidden.
  const pausedAt = await page.evaluate<number>('Date.now()');
  await page.clock.pauseAt(pausedAt + 100);
  await page.evaluate(`(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  })()`);
  // The wall clock jumps over the bowl without firing any timer, so no store tick runs.
  const hiddenAt = await page.evaluate<number>('Date.now()');
  await page.clock.setSystemTime(hiddenAt + 1_500);
  await page.evaluate(`(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  })()`);
  await page.clock.runFor('00:01');
  await expect(page.locator(FLASH)).toHaveCount(0);
});

test('the reminder glow shows with the calendar open (§10, 1.1.3)', async ({ page }) => {
  await openApp(page);
  await startSession(page, 'Pisanie');
  await page.getByRole('button', { name: 'Kalendarz' }).click();
  await expect(page.getByRole('button', { name: '← Timer' })).toBeVisible();

  await page.clock.runFor('10:01');
  await expect(page.locator(FLASH)).toHaveCount(1);
});

test('switching timer, calendar, timer keeps one running glow (§10, 1.1.3)', async ({ page }) => {
  await openApp(page);
  await startSession(page, 'Pisanie');
  await page.evaluate(`(() => {
    window.glowStarts = 0;
    document.addEventListener('animationstart', (event) => {
      if (event.target.classList.contains('reminder-flash')) window.glowStarts += 1;
    });
  })()`);

  await page.clock.runFor('10:01');
  await expect(page.locator(FLASH)).toHaveCount(1);
  await page.getByRole('button', { name: 'Kalendarz' }).click();
  await expect(page.locator(FLASH)).toHaveCount(1);
  await page.getByRole('button', { name: '← Timer' }).click();
  await page.clock.runFor('00:01');
  await expect(page.locator(FLASH)).toHaveCount(1);

  expect(await page.evaluate('window.glowStarts')).toBe(1);
});
