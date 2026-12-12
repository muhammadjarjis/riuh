import { defineConfig } from '@playwright/test';

// Fixed test values, not real secrets. The e2e runs against its own database, never `riuh`.
const env = {
  DATABASE_URL: 'postgres://localhost:5432/riuh_e2e',
  ROOM_SECRET: '3580952cabf3219a8a748792fa15009120568a1d2b866d9e8b08a182c19b4a1a',
  BETTER_AUTH_SECRET: '90afb822517e8615b78e2530ba56705c6cba80cb0a4b39657ddd2079bb40f7b6',
  BETTER_AUTH_URL: 'http://localhost:3000',
  AUTH_DEV_LOGIN: '1',
  WEB_ORIGIN: 'http://localhost:3000',
  RIUH_AI_FAKE: '1',
  AI_GENERATION_ENABLED: '1',
  AI_GATEWAY_API_KEY: 'dummy-e2e-key',
};

export default defineConfig({
  globalSetup: './e2e/global-setup.ts',
  testDir: 'e2e',
  testIgnore: 'prod/**',
  timeout: 180_000,
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://localhost:3000', trace: 'retain-on-failure' },
  webServer: [
    { command: 'npm run start -w @riuh/server', url: 'http://localhost:8787/health', reuseExistingServer: false, env, timeout: 60_000 },
    { command: 'npm run dev -w web', url: 'http://localhost:3000', reuseExistingServer: false, env, timeout: 120_000 },
  ],
});
