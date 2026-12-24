/**
 * What every parser returns: one run's results, in the same shape whichever runner wrote them.
 *
 * Text is kept as the runner wrote it, secrets included. Whatever shows or exports it redacts
 * it first (suite handoff, section 4).
 */

/** How one attempt went, against what the test expected of it. */
export type AttemptStatus = 'passed' | 'failed' | 'timedOut' | 'skipped' | 'interrupted'

/**
 * How the test went over all its attempts. `flaky` means only that it failed and then passed on
 * a retry: it says nothing about whether the test or the app is at fault.
 */
export type Outcome = 'passed' | 'failed' | 'flaky' | 'skipped'

export interface Failure {
  /** The error's type, where the format names it apart from the message. */
  type?: string
  message: string
  /** The stack, or whatever longer text the runner gave. It may repeat the message. */
  stack?: string
}

export interface Attempt {
  status: AttemptStatus
  durationMs?: number
  /** Why it didn't pass; empty when it did. */
  errors: Failure[]
  /** A Playwright trace, as the report names it: absolute in JSON, relative to the report in XML. */
  tracePath?: string
}

export interface ParsedTest {
  /** The test file, or the class for runners that report classes. */
  suite: string
  /** Describe blocks and title, joined the way the runner joins them. */
  name: string
  /** The Playwright project (a browser, usually), or empty. The same test in another is another test. */
  project: string
  outcome: Outcome
  /** In the order they ran. Empty for a test the run never reached. */
  attempts: Attempt[]
}

export interface ParsedReport {
  format: 'playwright-json' | 'junit-xml'
  /** ISO 8601, when the report says. */
  startedAt?: string
  tests: ParsedTest[]
  /** Errors outside any test, such as a failed global setup. */
  errors: Failure[]
}

export type ParseResult = { ok: true; report: ParsedReport } | { ok: false; error: string }
