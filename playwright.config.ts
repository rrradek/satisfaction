import { defineConfig, devices } from '@playwright/test';

// E2E tests of the built app (spec §21). The clock is faked per test with `page.clock`.
export default defineConfig({
  testDir: './e2e',
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    ...devices['Desktop Chrome'],
    // The installed Google Chrome: preinstalled on GitHub's runners, so CI installs no browser.
    channel: 'chrome',
    baseURL: 'http://localhost:4173',
    locale: 'pl-PL',
    timezoneId: 'Europe/Warsaw',
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
