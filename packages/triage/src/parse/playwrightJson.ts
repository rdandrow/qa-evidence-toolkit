/**
 * Playwright's JSON report. Its shape is `JSONReport` in `playwright/types/testReporter.d.ts`;
 * this reads only the parts Triage uses, and checks each, since a report is an untrusted file.
 */

import type { Attempt, AttemptStatus, Failure, Outcome, ParsedReport, ParsedTest, ParseResult } from '../report.ts'
import { checkDepth, isoTime, ParseError, parseResult } from './parseError.ts'

type Json = Record<string, unknown>

const OUTCOMES: Record<string, Outcome> = {
  expected: 'passed',
  unexpected: 'failed',
  flaky: 'flaky',
  skipped: 'skipped',
}
const STATUSES: readonly unknown[] = ['passed', 'failed', 'timedOut', 'skipped', 'interrupted'] satisfies AttemptStatus[]

export function parsePlaywrightJson(text: string): ParseResult {
  return parseResult(() => {
    let root: unknown
    try {
      root = JSON.parse(text.replace(/^\uFEFF/, ''))
    } catch (error) {
      throw new ParseError(`not valid JSON: ${(error as Error).message}`)
    }
    if (!isObject(root) || !Array.isArray(root.suites) || !isObject(root.stats)) {
      throw new ParseError('not a Playwright JSON report: it has no suites and stats')
    }

    const tests: ParsedTest[] = []
    root.suites.forEach((suite, i) => readSuite(suite, `suites[${i}]`, undefined, [], tests))
    const report: ParsedReport = { format: 'playwright-json', tests, errors: list(root, 'errors', '').map(readError) }
    const startedAt = typeof root.stats.startTime === 'string' ? isoTime(root.stats.startTime) : undefined
    if (startedAt) report.startedAt = startedAt
    return report
  })
}

/**
 * `file` is undefined at the top, where the suite is the file itself. It's the file that ran:
 * a spec's own `file` is where `test()` was called, which is a helper's for tests two files
 * share. `titles` are the describe blocks so far; an unnamed one adds nothing, as in Playwright.
 */
function readSuite(value: unknown, path: string, file: string | undefined, titles: string[], tests: ParsedTest[]): void {
  checkDepth(titles.length)
  const suite = object(value, path)
  // The file's title is its path too, but with backslashes on Windows, where `file` has slashes.
  const ranIn = file ?? string(suite, 'file', path)
  const inside = file === undefined ? titles : [...titles, string(suite, 'title', path)]

  list(suite, 'specs', path).forEach((item, i) => {
    const specPath = `${path}.specs[${i}]`
    const spec = object(item, specPath)
    const name = [...inside.filter((part) => part !== ''), string(spec, 'title', specPath)].join(' › ')
    list(spec, 'tests', specPath).forEach((test, j) => tests.push(readTest(test, `${specPath}.tests[${j}]`, ranIn, name)))
  })
  list(suite, 'suites', path).forEach((child, i) => readSuite(child, `${path}.suites[${i}]`, ranIn, inside, tests))
}

function readTest(value: unknown, path: string, suite: string, name: string): ParsedTest {
  const test = object(value, path)
  const status = string(test, 'status', path)
  if (!Object.hasOwn(OUTCOMES, status)) throw new ParseError(`${path}.status is not one Playwright writes: ${status}`)
  return {
    suite,
    name,
    project: string(test, 'projectName', path),
    outcome: OUTCOMES[status],
    attempts: list(test, 'results', path).map((result, i) => readResult(result, `${path}.results[${i}]`, test.expectedStatus)),
  }
}

function readResult(value: unknown, path: string, expected: unknown): Attempt {
  const result = object(value, path)
  // A result with no status is one the run stopped before it finished.
  const raw = result.status ?? 'interrupted'
  if (!STATUSES.includes(raw)) throw new ParseError(`${path}.status is not one Playwright writes: ${String(raw)}`)

  let status = raw as AttemptStatus
  let errors = readErrors(result, path)
  if (expected === 'failed' && status === 'failed') {
    // `test.fail()`: failing was the right result.
    status = 'passed'
  } else if (expected === 'failed' && status === 'passed') {
    status = 'failed'
    errors = [{ message: 'Expected to fail, but passed.' }]
  }
  if (status === 'passed' || status === 'skipped') errors = []

  const attempt: Attempt = { status, errors }
  if (typeof result.duration === 'number' && result.duration >= 0) attempt.durationMs = result.duration
  const tracePath = list(result, 'attachments', path).find((a) => isObject(a) && a.name === 'trace' && typeof a.path === 'string')
  if (tracePath) attempt.tracePath = (tracePath as { path: string }).path
  return attempt
}

/** `error` is the first of `errors`, and the only one the report gives a stack of its own. */
function readErrors(result: Json, path: string): Failure[] {
  const rest = list(result, 'errors', path)
  return isObject(result.error) ? [readError(result.error), ...rest.slice(1).map(readFormatted)] : rest.map(readFormatted)
}

/** A line of a code frame: `> 12 | code`, or the marker under it, `     |   ^`. One way to match each, so a long line stays fast. */
const FRAME_LINE = /^[> ] +\d+ \||^ +\|[ \t]*\^/

// What a run with colors on (`FORCE_COLOR=1`, or a terminal) wraps the frame's and the stack's lines in.
// oxlint-disable-next-line no-control-regex -- the escape character is what this looks for
const COLOR = /\u001b\[[0-9;]*m/g

/**
 * An entry of `errors`: Playwright writes its message, a code frame and its stack as one text.
 * Taken apart to match `error`, so one failure reads the same whether it came first or second.
 */
function readFormatted(value: unknown): Failure {
  const failure = readError(value)
  const lines = failure.message.split('\n')
  // Told by their text alone. The message keeps its colors, as `error`'s does; the stack loses them, as `error`'s has none.
  const plain = lines.map((line) => line.replace(COLOR, ''))
  let end = lines.length
  while (end > 0 && /^\s+at /.test(plain[end - 1])) end -= 1
  const stack = plain.slice(end)
  if (stack.length === 0) return failure
  let frame = end
  while (frame > 0 && FRAME_LINE.test(plain[frame - 1])) frame -= 1
  // A frame has a blank line above it and marks a line with `>`; a table in the message doesn't.
  if (plain[frame - 1] === '' && plain.slice(frame, end).some((line) => line.startsWith('>'))) end = frame
  const message = lines.slice(0, end).join('\n').trimEnd()
  return message === '' ? failure : { message, stack: [message, ...stack].join('\n') }
}

/** A thrown value that wasn't an Error has `value` in place of `message`. */
function readError(value: unknown): Failure {
  const error = isObject(value) ? value : {}
  const said = [error.message, error.value].find((text) => typeof text === 'string' && text !== '')
  const failure: Failure = { message: (said as string | undefined) ?? '(no message)' }
  if (typeof error.stack === 'string' && error.stack !== '') failure.stack = error.stack
  return failure
}

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function object(value: unknown, path: string): Json {
  if (!isObject(value)) throw new ParseError(`${path} must be an object`)
  return value
}

function string(from: Json, key: string, path: string): string {
  const value = from[key]
  if (typeof value !== 'string') throw new ParseError(`${path}.${key} must be a string`)
  return value
}

/** A list the report may leave out. */
function list(from: Json, key: string, path: string): unknown[] {
  const value = from[key] ?? []
  if (!Array.isArray(value)) throw new ParseError(`${path ? `${path}.` : ''}${key} must be an array`)
  return value
}
