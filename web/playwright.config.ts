import { defineConfig, devices } from '@playwright/test';

// Not run in the development sandbox (no browser system libraries). Run locally / in CI:
//   npm i -D @playwright/test && npx playwright install --with-deps chromium
//   API on :3001 (non-production, so launch exposes _devTrackingUrls) and web on :3000, then: npm run test:e2e
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: process.env.E2E_WEB_URL ?? 'http://localhost:3000', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
});
