import { defineConfig, devices } from '@playwright/test'

const PORT = 4317
// GitHub Actions sets CI=true. `CI=1` works locally; `CI=false` and `CI=0` stay local.
const isCI = process.env.CI === 'true' || process.env.CI === '1'

// End-to-end tests run against a production build of the app (the e2e build: the same
// bundle plus the test-only state reader, see src/store/testState.ts), served on its own
// port. Never the dev server: the built bundle is what the Electron shell will load.
export default defineConfig({
  testDir: './e2e',
  // Playwright's default also matches *.test.ts, which are Vitest's.
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  // A test that passes only on a retry is a bug to fix, not a pass.
  failOnFlakyTests: isCI,
  // One worker in CI, as Playwright recommends there: each test gets the whole runner.
  workers: isCI ? 1 : undefined,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    // The size the canvas geometry in the browser checks was measured at.
    viewport: { width: 1440, height: 900 },
    trace: isCI ? 'on-first-retry' : 'retain-on-failure',
    // Paste and copy go through the real clipboard.
    permissions: ['clipboard-read', 'clipboard-write'],
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: 'npm run build:e2e && npm run preview:e2e',
    url: `http://127.0.0.1:${PORT}`,
    // Never adopt a server that's already there: it could be serving a stale build.
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
