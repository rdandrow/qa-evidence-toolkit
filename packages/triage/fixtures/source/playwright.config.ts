import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  retries: 1,
  workers: 1,
  timeout: 500,
  reporter: [
    ['json', { outputFile: 'playwright.json' }],
    process.env.WITH_RETRIES
      ? ['junit', { outputFile: 'playwright-junit-retries.xml', includeRetries: true }]
      : ['junit', { outputFile: 'playwright-junit.xml' }],
  ],
  projects: [{ name: 'chromium' }, { name: 'webkit' }],
})
