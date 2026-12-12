import { defineConfig } from '@playwright/test';

if (!process.env.PROD_URL) throw new Error('Set PROD_URL to the production URL');

// Smoke test against the deployed site. No webServer: set PROD_URL to the Vercel production URL.
export default defineConfig({
  testDir: 'e2e/prod',
  timeout: 180_000, // covers a cold Render start
  workers: 1,
  reporter: 'list',
  use: { baseURL: process.env.PROD_URL, trace: 'retain-on-failure' },
});
