import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  plugins: [react()],
  define: {
    // App version from package.json, shown in the bottom-left corner.
    __APP_VERSION__: JSON.stringify(pkg.version),
    // Build date `YYYY-MM-DD`, sent as `app_version` to the session log (spec §24.3).
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    passWithNoTests: true,
  },
});
