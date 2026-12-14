import { test as base, expect } from '@playwright/test'
import { ComparePage } from './pages/ComparePage'
import { ReportPage } from './pages/ReportPage'
import { scanPage, type A11yProblem } from './support/axe'

interface Fixtures {
  /** The Compare page, already open. */
  compare: ComparePage
  /** The Report tab, on the page `compare` opened. */
  report: ReportPage
  /** Opens the app again in a new tab of the same browser, as someone coming back to it does. */
  openInNewTab: () => Promise<{ compare: ComparePage; report: ReportPage }>
  /** Scans the current page for accessibility problems. */
  scanA11y: () => Promise<A11yProblem[]>
}

export const test = base.extend<Fixtures>({
  compare: async ({ page }, provide) => {
    const compare = new ComparePage(page)
    await compare.open()
    await provide(compare)
  },
  report: async ({ page, compare }, provide) => {
    // `compare` opens the page.
    void compare
    await provide(new ReportPage(page))
  },
  openInNewTab: async ({ context }, provide) => {
    await provide(async () => {
      const page = await context.newPage()
      const compare = new ComparePage(page)
      await compare.open()
      return { compare, report: new ReportPage(page) }
    })
  },
  scanA11y: async ({ page }, provide) => {
    await provide(() => scanPage(page))
  },
})

export { expect }
