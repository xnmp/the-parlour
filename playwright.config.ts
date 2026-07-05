import { defineConfig } from '@playwright/test';

/**
 * E2E runs against the production server (serves built web + /ws) on a
 * dedicated port. Tests create multiple browser contexts to simulate
 * multiple players at one table. PW_PORT lets parallel runners use
 * distinct ports (default 8091).
 */
const port = Number(process.env.PW_PORT ?? 8091);
// PW_DIST points the server at an isolated web build (parallel runners).
const distEnv = process.env.PW_DIST ? ` WEB_DIST=${process.env.PW_DIST}` : '';

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `PORT=${port}${distEnv} npx tsx packages/server/src/main.ts`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
