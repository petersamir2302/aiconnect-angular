// The built page on its own server, in a desktop and a phone browser.

import { defineConfig, devices } from '@playwright/test';

const PORT = 4611;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 20_000,
  use: { channel: 'chrome', baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: { command: 'npm run serve', env: { PORT: String(PORT) }, port: PORT, reuseExistingServer: false },
});
