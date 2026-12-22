import { expect, test } from '@playwright/test';
import { openApp, startSession } from './helpers';

// One test per UI-visible feature, added with the feature (CLAUDE.md, spec §21).

test('the window edge flashes with the 10-minute reminder (§10, 1.1.2)', async ({ page }) => {
  await openApp(page);
  await startSession(page, 'Pisanie');
  const flash = page.locator('.reminder-flash');

  await page.clock.runFor('09:50');
  await expect(flash).toHaveCount(0);

  await page.clock.runFor('00:12');
  await expect(flash).toHaveCount(1);
});
