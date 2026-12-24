/**
 * JUnit XML. There's no one standard, so this reads what the common writers share: suites
 * (nested or not) of `testcase`, with `failure`, `error` and `skipped`, plus Maven Surefire's
 * `flakyFailure` and `rerunFailure` for retries, which Playwright writes with `includeRetries`.
 *
 * A report without those can't show a retry: Playwright by default, and Vitest, write a test
 * that passed on its second try as a plain pass.
 */

import type { Attempt, Failure, ParsedReport, ParsedTest, ParseResult } from '../report.ts'
import { isoTime, ParseError, parseResult } from './parseError.ts'
import { readXml, type XmlElement } from './xml.ts'

const FAILED = ['failure', 'error']
/** Tries that failed before one that passed. */
const FLAKY = ['flakyFailure', 'flakyError']
/** Tries after the first, in a test that never passed. */
const RERUN = ['rerunFailure', 'rerunError']

interface Found {
  test: ParsedTest
  hostname: string
}

export function parseJUnitXml(text: string): ParseResult {
  return parseResult(() => {
    const root = readXml(text)
    if (root.name !== 'testsuites' && root.name !== 'testsuite') {
      throw new ParseError(`not a JUnit XML report: it starts with <${root.name}>`)
    }
    const found: Found[] = []
    const errors: Failure[] = []
    const starts: string[] = []
    readSuite(root, '', found, errors, starts)

    const byHost = hostnameTellsCopiesApart(found)
    const tests = found.map(({ test, hostname }) => (byHost ? { ...test, project: hostname } : test))
    const report: ParsedReport = { format: 'junit-xml', tests, errors }
    // All in one form (`toISOString`), so they sort as text.
    if (starts.length > 0) report.startedAt = starts.sort()[0]
    return report
  })
}

function readSuite(suite: XmlElement, outerHost: string, found: Found[], errors: Failure[], starts: string[]): void {
  const hostname = suite.attributes.hostname || outerHost
  const start = isoTime(suite.attributes.timestamp ?? '')
  if (start) starts.push(start)
  for (const child of suite.children) {
    if (child.name === 'testsuite') readSuite(child, hostname, found, errors, starts)
    else if (child.name === 'testcase') found.push({ test: readTest(child, suite.attributes.name ?? ''), hostname })
    else if (FAILED.includes(child.name)) errors.push(readFailure(child))
  }
}

function readTest(testcase: XmlElement, suiteName: string): ParsedTest {
  const { name, classname, file } = testcase.attributes
  if (!name) throw new ParseError(`a testcase in the suite "${suiteName}" has no name`)
  const { outcome, attempts } = readAttempts(testcase)
  return { suite: classname || file || suiteName, name, project: '', outcome, attempts }
}

function readAttempts(testcase: XmlElement): Pick<ParsedTest, 'outcome' | 'attempts'> {
  const named = (names: string[]) => testcase.children.filter((child) => names.includes(child.name))
  const failures = named(FAILED).map(readFailure)
  const flaky = named(FLAKY).map(readRetry)
  const reruns = named(RERUN).map(readRetry)

  if (failures.length > 0 || reruns.length > 0) {
    const first = failures.length > 0 ? [attempt(testcase, 'failed', failures)] : []
    return { outcome: 'failed', attempts: [...first, ...flaky, ...reruns] }
  }
  if (named(['skipped']).length > 0) return { outcome: 'skipped', attempts: [attempt(testcase, 'skipped')] }
  return { outcome: flaky.length > 0 ? 'flaky' : 'passed', attempts: [...flaky, attempt(testcase, 'passed')] }
}

function readRetry(element: XmlElement): Attempt {
  return attempt(element, 'failed', [readFailure(element)])
}

/** From a `testcase`, or from a retry's element inside one: both have a time and their own output. */
function attempt(element: XmlElement, status: Attempt['status'], errors: Failure[] = []): Attempt {
  const result: Attempt = { status, errors }
  const durationMs = milliseconds(element.attributes.time)
  if (durationMs !== undefined) result.durationMs = durationMs
  const output = childText(element, 'system-out')
  // Playwright names its attachments this way, one to a line.
  const trace = /\[\[ATTACHMENT\|((?:[^\]\n]*[\\/])?trace(?:-[0-9a-f]+)?\.zip)\]\]/.exec(output)
  if (trace) result.tracePath = trace[1]
  return result
}

function readFailure(element: XmlElement): Failure {
  const text = (childText(element, 'stackTrace') || element.text).trim()
  const { type, message } = element.attributes
  const failure: Failure = { message: message || text.split('\n')[0] || '(no message)' }
  if (type) failure.type = type
  if (text) failure.stack = text
  return failure
}

function childText(element: XmlElement, name: string): string {
  return element.children
    .filter((child) => child.name === name)
    .map((child) => child.text)
    .join('\n')
}

/** Seconds, which some writers group with commas (`1,234.5`). */
function milliseconds(time = ''): number | undefined {
  const seconds = Number.parseFloat(time.replaceAll(',', ''))
  return seconds >= 0 ? Math.round(seconds * 1_000_000) / 1000 : undefined
}

/**
 * Playwright puts the project (`chromium`) in a suite's hostname, where other runners put the
 * machine. Without it, a test that fails in one browser and passes in another looks like one
 * flaky test. So it's used only when one test is in the report under two hostnames.
 */
function hostnameTellsCopiesApart(found: Found[]): boolean {
  const hosts = new Map<string, string>()
  return found.some(({ test, hostname }) => {
    const key = JSON.stringify([test.suite, test.name])
    const seen = hosts.get(key)
    hosts.set(key, hostname)
    return seen !== undefined && seen !== hostname
  })
}
