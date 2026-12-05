import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

const baseURL = 'http://localhost:4173'
const chromium =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ||
  (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const preview = 'npm run preview -- --port 4173 --strictPort --bypass-lock'

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.e2e.ts',
  timeout: 40_000,
  expect: { timeout: 8_000 },
  workers: 2,
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    trace: 'retain-on-failure',
    launchOptions: {
      executablePath: chromium,
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    },
  },
  webServer: {
    command: process.env.PLAYWRIGHT_PREBUILT === '1' ? preview : 'npm run build && ' + preview,
    url: baseURL,
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' },
    stdout: 'pipe',
    timeout: 120_000,
  },
})
