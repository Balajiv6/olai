import { defineConfig, devices } from '@playwright/test';
import { E2E_CLIENT_PORT, E2E_CLIENT_URL, E2E_DATA_DIR, E2E_SERVER_PORT } from './playwright/helpers/env';

export default defineConfig({
  testDir: './playwright/tests',
  fullyParallel: false,           // run serially – tests share server session state
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [['html', { outputFolder: 'playwright/report', open: 'never' }], ['list']],
  globalSetup: './playwright/global-setup.ts',
  globalTeardown: './playwright/global-teardown.ts',
  use: {
    baseURL: E2E_CLIENT_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 10_000,
    navigationTimeout: 15_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  // Isolated servers: separate ports + throwaway data dir, test-only endpoints enabled.
  webServer: [
    {
      command: 'npx tsx src/server.ts',
      cwd: './server',
      url: `http://localhost:${E2E_SERVER_PORT}/api/auth/status`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        PORT: String(E2E_SERVER_PORT),
        OLAI_DATA_DIR: E2E_DATA_DIR,
        ENABLE_TEST_ENDPOINTS: '1',
        CORS_ORIGINS: E2E_CLIENT_URL,
      },
    },
    {
      command: `npx vite --port ${E2E_CLIENT_PORT} --strictPort`,
      cwd: './client',
      url: E2E_CLIENT_URL,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { VITE_SERVER_URL: `http://localhost:${E2E_SERVER_PORT}` },
    },
  ],
});
