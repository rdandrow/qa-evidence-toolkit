import { test as base, expect } from '@playwright/test'
import { ComparePage } from './pages/ComparePage'
import { scanPage, type A11yProblem } from './support/axe'

interface Fixtures {
  /** The Compare page, already open. */
  compare: ComparePage
  /** Scans the current page for accessibility problems. */
  scanA11y: () => Promise<A11yProblem[]>
}

export const test = base.extend<Fixtures>({
  compare: async ({ page }, provide) => {
    const compare = new ComparePage(page)
    await compare.open()
    await provide(compare)
  },
  scanA11y: async ({ page }, provide) => {
    await provide(() => scanPage(page))
  },
})

export { expect }
