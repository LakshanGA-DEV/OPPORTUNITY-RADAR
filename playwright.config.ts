import { existsSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from '@playwright/test';

const port = 3100;
export const baseURL = `http://localhost:${port}`;
const database = process.env.TEST_DATABASE_URL ?? 'postgres://radar:radar_local_only@127.0.0.1:54329/opportunity_radar_test';
// Uses an installed Chrome when asked to; otherwise `npx playwright install chromium`.
const executablePath = process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH) ? process.env.CHROME_PATH : undefined;

/** Runs the production build against a throwaway database filled with invented fixtures. */
export default defineConfig({
  testDir: 'tests/e2e', fullyParallel: false, workers: 1, retries: 0, forbidOnly: !!process.env.CI, timeout: 45_000,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, trace: 'retain-on-failure', launchOptions: { executablePath }, timezoneId: 'Asia/Kolkata', locale: 'en-IN' },
  webServer: {
    command: `npx tsx tests/e2e/seed.ts && npx next start -p ${port}`, url: `${baseURL}/api/health`, reuseExistingServer: false, timeout: 60_000,
    env: { DATABASE_URL: database, BETTER_AUTH_URL: baseURL, BETTER_AUTH_SECRET: 'e2e-only-secret-that-is-long-enough-000', CRON_SECRET: 'e2e-only-cron-secret-000000000', REGISTRY_DIR: path.resolve('.data/e2e'), AUTH_SIGN_IN_MAX: '50', AUTH_SIGN_UP_MAX: '50' },
  },
});
