/**
 * JUnit XML. There's no one standard, so this reads what the common writers share: suites
 * (nested or not) of `testcase`, with `failure`, `error` and `skipped`, plus Maven Surefire's
 * `flakyFailure` and `rerunFailure` for retries, which Playwright writes with `includeRetries`.
 *
 * A report without those can't show a retry: Playwright by default, and Vitest, write a test
 * that passed on its second try as a plain pass.
 */

import type { Attempt, Failure, ParsedReport, ParsedTest, ParseResult } from '../report.ts'
import { checkDepth, isoTime, ParseError, parseResult } from './parseError.ts'
import { readXml, type XmlElement } from './xml.ts'

const FAILED = ['failure', 'error']
/** Tries that failed before one that passed. */
const FLAKY = ['flakyFailure', 'flakyError']
/** Tries after the first, in a test that never passed. */
const RERUN = ['rerunFailure', 'rerunError']

/** Where Vitest puts errors from outside any test, each as a testcase named after its message. */
const VITEST_UNHANDLED = 'vitest unhandled errors'

/** What reading a report collects. */
interface Found {
  tests: ParsedTest[]
  errors: Failure[]
  starts: string[]
  /** Whether Playwright wrote it, so each suite's hostname is a project. */
  playwright: boolean
  /** Whether Playwright put the project in every test's name as well (`includeProjectInTestName`). */
  projectInNames: boolean
}

export function parseJUnitXml(text: string): ParseResult {
  return parseResult(() => {
    const root = readXml(text)
    if (root.name !== 'testsuites' && root.name !== 'testsuite') {
      throw new ParseError(`not a JUnit XML report: it starts with <${root.name}>`)
    }
    const playwright = isPlaywrights(root)
    const found: Found = { tests: [], errors: [], starts: [], playwright, projectInNames: playwright && hasProjectInNames(root) }
    readSuite(root, 0, found)
    const report: ParsedReport = { format: 'junit-xml', tests: found.tests, errors: found.errors }
    // All in one form (`toISOString`), so they sort as text.
    if (found.starts.length > 0) report.startedAt = found.starts.sort()[0]
    return report
  })
}

/**
 * Playwright puts the project (`chromium`) in a suite's hostname, where other runners put the
 * machine. Without it, a test that fails in one browser and passes in another looks like one
 * flaky test; a machine's name taken for one would make every test look new on every run. So
 * Playwright's reports are told by their form: an `id` on the root, a hostname on each suite,
 * and each test's class the name of its suite.
 */
function isPlaywrights(root: XmlElement): boolean {
  return (
    root.name === 'testsuites' &&
    root.attributes.id !== undefined &&
    root.children.every(
      ({ attributes, children }) =>
        attributes.hostname !== undefined && children.every((child) => child.name === 'testcase' && child.attributes.classname === attributes.name),
    )
  )
}

/** Every name, or none: one test's own title can start like a project (`[chromium] opens`). */
function hasProjectInNames(root: XmlElement): boolean {
  return root.children.every(({ attributes, children }) => {
    const prefix = projectPrefix(attributes.hostname)
    return children.every((child) => child.attributes.name?.startsWith(prefix))
  })
}

function projectPrefix(project: string): string {
  return project ? `[${project}] ` : ''
}

function readSuite(suite: XmlElement, depth: number, found: Found): void {
  checkDepth(depth)
  const { name = '', hostname = '', timestamp = '' } = suite.attributes
  const start = isoTime(timestamp)
  if (start) found.starts.push(start)
  for (const child of suite.children) {
    if (child.name === 'testsuite') readSuite(child, depth + 1, found)
    else if (FAILED.includes(child.name)) found.errors.push(readFailure(child))
    else if (child.name === 'testcase') {
      if (name === VITEST_UNHANDLED) found.errors.push(...failuresOf(child))
      else found.tests.push(found.playwright ? asPlaywrights(readTest(child, name), hostname, found.projectInNames) : readTest(child, name))
    }
  }
}

function readTest(testcase: XmlElement, suiteName: string): ParsedTest {
  const { name, classname, file } = testcase.attributes
  if (name === undefined) throw new ParseError(`a testcase in the suite "${suiteName}" has no name`)
  const { outcome, attempts } = readAttempts(testcase)
  return { suite: classname || file || suiteName, name, project: '', outcome, attempts }
}

/** Names a test as Playwright's JSON report does: slashes in the file (Windows writes `\\`), and the project apart. */
function asPlaywrights(test: ParsedTest, project: string, projectInName: boolean): ParsedTest {
  const name = projectInName ? test.name.slice(projectPrefix(project).length) : test.name
  return { ...test, suite: test.suite.replaceAll('\\', '/'), name, project }
}

function failuresOf(testcase: XmlElement): Failure[] {
  return testcase.children.filter((child) => FAILED.includes(child.name)).map(readFailure)
}

function readAttempts(testcase: XmlElement): Pick<ParsedTest, 'outcome' | 'attempts'> {
  const named = (names: string[]) => testcase.children.filter((child) => names.includes(child.name))
  const failures = failuresOf(testcase)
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
  // Playwright names its attachments this way, one to a line. Without `includeRetries` every
  // attempt's are here together, in order: the one that passed was the last.
  const traces = tracePaths(childText(element, 'system-out'))
  const trace = status === 'passed' ? traces.at(-1) : traces[0]
  if (trace) result.tracePath = trace
  return result
}

function tracePaths(output: string): string[] {
  const mark = '[[ATTACHMENT|'
  return output
    .split('\n')
    .filter((line) => line.startsWith(mark) && line.endsWith(']]'))
    .map((line) => line.slice(mark.length, -2))
    .filter((path) => /^trace(?:-[0-9a-f]+)?\.zip$/.test(path.split(/[\\/]/).at(-1) ?? ''))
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

/** Seconds, which some writers group with commas (`1,234.5`). Only a whole, finite number: `parseFloat` alone reads "12abc" and "Infinity". */
function milliseconds(time = ''): number | undefined {
  const text = time.trim().replaceAll(',', '')
  if (!/^[\d.]+(?:e[+-]?\d+)?$/i.test(text)) return undefined
  // Checked once multiplied: 1e305 seconds is finite, and its milliseconds aren't.
  const ms = Math.round(Number(text) * 1_000_000) / 1000
  return Number.isFinite(ms) ? ms : undefined
}
