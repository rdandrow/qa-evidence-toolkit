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
    const app = await playwright._electron.launch({
      cwd: APP_FOLDER,
      args: [APP_FOLDER, `--user-data-dir=${testInfo.outputPath('data')}`],
      env: { ...process.env, COMPARE_PAGE_DIR: 'dist-e2e' },
      // As users run it. Playwright turns the sandbox off otherwise.
      chromiumSandbox: true,
    })
    await provide(new DesktopShell(app, await app.firstWindow()))
    await app.close()
  },
  compare: async ({ shell }, provide) => {
    const compare = new ComparePage(shell.window)
    await compare.main.waitFor()
    await provide(compare)
  },
})

export { expect }
