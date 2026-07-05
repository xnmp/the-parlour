import { defineConfig } from '@playwright/test';

/**
 * E2E runs against the production server (serves built web + /ws) on a
 * dedicated port. Tests create multiple browser contexts to simulate
 * multiple players at one table.
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:8091',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'PORT=8091 npx tsx packages/server/src/main.ts',
    url: 'http://localhost:8091',
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
