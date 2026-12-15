import { defineConfig } from '@playwright/test'

const url = 'http://127.0.0.1:4173'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.js',
  use: {
    baseURL: url,
    browserName: 'chromium',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
})
