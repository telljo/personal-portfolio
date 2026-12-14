import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  use: { baseURL, channel: 'chromium', trace: 'retain-on-failure' },
  webServer: {
    command: 'node scripts/serve-static.mjs',
    url: baseURL
  },
  projects: [
    { name: 'desktop', use: devices['Desktop Chrome'] },
    { name: 'mobile', use: devices['Pixel 7'] }
  ]
});
