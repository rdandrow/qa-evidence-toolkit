import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, test as base } from '@playwright/test'
import { ComparePage } from '../e2e/pages/ComparePage'
import { DesktopShell } from './DesktopShell'

interface Fixtures {
  /** The running app. */
  shell: DesktopShell
  /** The page in its window, driven as in the browser specs. */
  compare: ComparePage
}

const APP_FOLDER = path.resolve(import.meta.dirname, '..')

export const test = base.extend<Fixtures>({
  shell: async ({ playwright }, provide, testInfo) => {
    // Not in the test's output folder, which CI uploads.
    const data = await mkdtemp(path.join(tmpdir(), 'compare-desktop-'))
    try {
      const app = await playwright._electron.launch({
        cwd: APP_FOLDER,
        args: [APP_FOLDER, `--user-data-dir=${data}`],
        env: { ...process.env, COMPARE_PAGE_DIR: 'dist-e2e' },
        // As users run it. Playwright turns the sandbox off otherwise.
        chromiumSandbox: true,
      })
      try {
        // The `trace` option covers only browsers Playwright starts itself.
        const { tracing } = app.context()
        await tracing.start({ screenshots: true, snapshots: true })
        await provide(new DesktopShell(app, await app.firstWindow()))
        const failed = testInfo.status !== testInfo.expectedStatus
        const trace = testInfo.outputPath('trace.zip')
        await tracing.stop(failed ? { path: trace } : undefined)
        if (failed) await testInfo.attach('trace', { path: trace, contentType: 'application/zip' })
      } finally {
        await app.close()
      }
    } finally {
      // Helper processes can still be writing there for a moment after the app has closed.
      await rm(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    }
  },
  compare: async ({ shell }, provide) => {
    const compare = new ComparePage(shell.window)
    await compare.main.waitFor()
    await provide(compare)
  },
})

export { expect }
