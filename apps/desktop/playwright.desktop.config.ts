import { defineConfig } from '@playwright/test'

const isCI = process.env.CI === 'true' || process.env.CI === '1'

// The desktop app itself: Electron with the built main process, showing the e2e build of the
// page. What the page does is covered by `npm run e2e` in a browser; these specs cover what
// only the desktop app has. `npm run e2e:desktop` builds both first.
export default defineConfig({
  testDir: './e2e-desktop',
  testMatch: '**/*.spec.ts',
  outputDir: './test-results/desktop',
  // Each test starts an app of its own, with a window on the screen.
  workers: 1,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  failOnFlakyTests: isCI,
  // These replace what's on the Mac's own clipboard, so they don't run unasked on yours.
  grepInvert: isCI ? undefined : /@clipboard/,
  reporter: isCI
    ? [['github'], ['html', { open: 'never', outputFolder: 'playwright-report/desktop' }]]
    : [['list']],
})
