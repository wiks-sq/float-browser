'use strict';
const { defineConfig } = require('@playwright/test');

// End-to-end tests drive the real Electron app (see tests/e2e/helpers.js).
module.exports = defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 1, // each test starts its own Float; running them one at a time keeps CI stable
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { trace: 'retain-on-failure', screenshot: 'only-on-failure' },
});
