import { defineConfig } from '@playwright/test';

/**
 * Browser smoke tests. The API (127.0.0.1:8000) must run; Vite is started
 * here if it is not already up. Chrome is used, so no browser download is
 * needed on a machine that has Chrome.
 */
export default defineConfig({
  testDir: './e2e',
  // `.e2e.ts` keeps these files out of `bun test`, which also runs `*.spec.ts`.
  testMatch: '**/*.e2e.ts',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:5173',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1280, height: 860 },
  },
  webServer: {
    command: 'bun run dev',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: true,
    timeout: 90_000,
  },
});
