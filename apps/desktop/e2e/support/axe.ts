import { AxeBuilder } from '@axe-core/playwright'
import type { Page } from '@playwright/test'

/** One accessibility problem, trimmed to what a failure message needs. */
export interface A11yProblem {
  rule: string
  impact: string
  help: string
  targets: string[]
}

/**
 * Scans the page as it is now (WCAG 2.0/2.1 A and AA rules). The canvas element itself is
 * skipped: its content is pixels, which axe can't read, and the plan records "the canvas
 * has no keyboard path" as a known limit.
 */
export async function scanPage(page: Page): Promise<A11yProblem[]> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude('canvas')
    .analyze()
  return results.violations.map((v) => ({
    rule: v.id,
    impact: v.impact ?? 'unknown',
    help: v.help,
    targets: v.nodes.map((n) => n.target.join(' ')),
  }))
}
