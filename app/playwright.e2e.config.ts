import { defineConfig } from '@playwright/test';

/**
 * Playwright configuration for the full mobile app workflow E2E suite (`e2e/workflows.spec.ts`).
 *
 * Runs the built Expo web export in a phone-sized viewport (390 × 844) with deterministic faked
 * APIs so every user journey can be verified automatically, watched live (`npm run test:e2e:headed`),
 * explored in Playwright's Cypress-style UI (`npm run test:e2e:ui`), or recorded as demo videos
 * (`npm run test:e2e:record`).
 */
const PORT = 8091;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const RECORD = process.env.E2E_RECORD === '1';
const SLOW_MO = process.env.E2E_SLOW_MO ? Number(process.env.E2E_SLOW_MO) : 0;

export default defineConfig({
  testDir: './e2e',
  testMatch: /workflows\.spec\.ts/,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: process.env.CI
    ? [['github'], ['list'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  webServer: {
    command: `npx expo export --platform web --clear && npx expo serve --port ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env: {
      EXPO_NO_TELEMETRY: '1',
      EXPO_PUBLIC_API_BASE_URL: 'https://picky-api.invalid',
      EXPO_PUBLIC_REASONING_API_BASE_URL: 'https://picky-reasoning.invalid',
      EXPO_PUBLIC_ZONE_SOURCE: 'stub',
    },
  },
  use: {
    baseURL: BASE_URL,
    viewport: { width: 390, height: 844 },
    launchOptions: {
      slowMo: Number.isFinite(SLOW_MO) ? SLOW_MO : 0,
    },
    video: RECORD
      ? { mode: 'on', size: { width: 390, height: 844 } }
      : { mode: 'retain-on-failure', size: { width: 390, height: 844 } },
    screenshot: RECORD ? 'on' : 'only-on-failure',
    trace: RECORD ? 'on' : 'retain-on-failure',
  },
});
