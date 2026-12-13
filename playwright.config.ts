import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';

dotenv.config({ quiet: true });

// Sharding demo branch: the stable set only. No simulated flakiness, and none of the
// tests that fail on purpose to feed the dashboard demos.
process.env.CHAOS ??= 'off';
const SKIP = new RegExp(
  [
    '@known-bug',
    '@trace-load',
    'passes only on retry',
    'payment API error with changing ids',
    'empty cart shows Continue Shopping',
    'Checkout takes a logged-in user to checkout',
  ].join('|'),
);
const UI_IGNORE = [/tests\/api\//, /tests\/responsive\//, /global\.setup\.ts/];

const isCI = !!process.env.CI;
const BASE_URL = process.env.BASE_URL || 'https://storedemo.testdino.com';

/**
 * TestDino Demo Store – Playwright test suite
 *
 * Projects
 *  - setup         : provisions the shared authenticated storage state (runs first)
 *  - chromium, firefox, webkit : all UI suites (smoke, e2e)
 *  - mobile-chrome             : responsive suites on a Pixel 7 profile
 *  - api                       : pure API tests (no browser)
 */
export default defineConfig({
  testDir: './tests',
  snapshotDir: './tests/visual/__screenshots__',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: 1,
  workers: process.env.CI ? 4 : undefined,
  reporter: process.env.CI ? 'blob' : 'html',
  timeout: 25 * 1000,
  expect: { timeout: 5 * 1000 },
  outputDir: 'test-results',

  use: {
    baseURL: BASE_URL,
    headless: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 8 * 1000,
    navigationTimeout: 20 * 1000,
    testIdAttribute: 'data-testid',
  },

  projects: [
    { name: 'setup', testMatch: /global\.setup\.ts/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
      testIgnore: UI_IGNORE,
      grepInvert: SKIP,
      dependencies: ['setup'],
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } },
      testIgnore: UI_IGNORE,
      grepInvert: SKIP,
      dependencies: ['setup'],
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } },
      testIgnore: UI_IGNORE,
      grepInvert: SKIP,
      dependencies: ['setup'],
    },
    {
      name: 'mobile-chrome',
      use: { ...devices['Pixel 7'] },
      testMatch: /tests\/responsive\/.*\.spec\.ts/,
      grepInvert: SKIP,
      dependencies: ['setup'],
    },
    {
      name: 'api',
      testMatch: /tests\/api\/.*\.spec\.ts/,
      grepInvert: SKIP,
      use: { baseURL: (process.env.API_BASE_URL || 'https://storedemo-api.testdino.com/api').replace(/\/$/, '') + '/' },
    },
  ],
});
