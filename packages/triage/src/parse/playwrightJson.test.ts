import { describe, expect, it } from 'vitest'
import { parsePlaywrightJson, type ParsedReport } from '../index.ts'
import fixture from '../../fixtures/playwright.json?raw'

function parsed(text: string): ParsedReport {
  const result = parsePlaywrightJson(text)
  if (!result.ok) throw new Error(result.error)
  return result.report
}

function find(report: ParsedReport, name: string, project = 'chromium') {
  const found = report.tests.filter((t) => t.name === name && t.project === project)
  expect(found).toHaveLength(1)
  return found[0]
}

/** A report with one test, whose results are given. */
function reportWith(results: unknown[], test: Record<string, unknown> = {}): string {
  return JSON.stringify({
    stats: { startTime: '2026-12-01T10:00:00.000Z' },
    errors: [],
    suites: [
      {
        title: 'a.spec.ts',
        file: 'a.spec.ts',
        specs: [{ title: 'works', file: 'a.spec.ts', tests: [{ projectName: '', expectedStatus: 'passed', status: 'expected', results, ...test }] }],
      },
    ],
  })
}

describe('parsePlaywrightJson, on a real report', () => {
  const report = parsed(fixture)

  it('reads every test once per project, with its outcome', () => {
    const outcomes = (project: string) =>
      Object.fromEntries(report.tests.filter((t) => t.project === project).map((t) => [t.name, t.outcome]))
    const shared = {
      'cart › adds an item': 'passed',
      'cart › passes on retry': 'flaky',
      'cart › is skipped': 'skipped',
      'cart › fails as expected': 'passed',
      'cart › passes unexpectedly': 'failed',
      'cart › times out': 'failed',
      'comes from a helper': 'passed',
      'is in an unnamed group': 'passed',
      'fails twice in one attempt': 'failed',
    }
    expect(report.format).toBe('playwright-json')
    expect(report.tests).toHaveLength(20)
    expect(outcomes('chromium')).toEqual({ ...shared, 'cart › totals › fails in webkit only': 'passed' })
    expect(outcomes('webkit')).toEqual({ ...shared, 'cart › totals › fails in webkit only': 'failed' })
  })

  it('names the spec a test ran in, even for one a helper file declares, and when the run started', () => {
    expect(new Set(report.tests.map((t) => t.suite))).toEqual(new Set(['cart.spec.ts', 'checkout.spec.ts']))
    expect(find(report, 'comes from a helper').suite).toBe('checkout.spec.ts')
    expect(report.startedAt).toBe(JSON.parse(fixture).stats.startTime)
  })

  it('keeps each attempt of a flaky test, with the error and trace of the one that failed', () => {
    const { attempts } = find(report, 'cart › passes on retry')
    expect(attempts.map((a) => a.status)).toEqual(['failed', 'passed'])
    expect(attempts[0].errors).toHaveLength(1)
    expect(attempts[0].errors[0].message).toContain('toBe')
    expect(attempts[0].errors[0].stack).toContain('cart.spec.ts:')
    expect(attempts[0].tracePath).toMatch(/^\/home\/runner\/.*-chromium\/trace\.zip$/)
    expect(attempts[1].errors).toEqual([])
    expect(attempts[1].tracePath).toMatch(/-retry1\/trace\.zip$/)
  })

  it('leaves the error of a test that failed as expected out', () => {
    expect(find(report, 'cart › fails as expected').attempts).toEqual([
      { status: 'passed', durationMs: expect.any(Number), errors: [] },
    ])
  })

  it('gives a test that passed when it should have failed an error saying so', () => {
    const { attempts } = find(report, 'cart › passes unexpectedly')
    expect(attempts.map((a) => a.status)).toEqual(['failed', 'failed'])
    expect(attempts[0].errors).toEqual([{ message: 'Expected to fail, but passed.' }])
  })

  it('reads the second error of an attempt like the first: the code frame out, the stack apart', () => {
    const [first, second] = find(report, 'fails twice in one attempt').attempts[0].errors
    expect(second.message).toBe(first.message.replace('first', 'second').replace('m2\u001b', 'm4\u001b').replace('m1\u001b[39m', 'm3\u001b[39m'))
    expect(second.stack).toMatch(/^Error: second.*\n {4}at \/home\/runner\/.*checkout\.spec\.ts:\d+:\d+$/s)
    expect(second.stack).not.toContain(' | ')
  })

  it('tells a timeout from a failure', () => {
    const { attempts } = find(report, 'cart › times out')
    expect(attempts.map((a) => a.status)).toEqual(['timedOut', 'timedOut'])
    expect(attempts[0].durationMs).toBeGreaterThanOrEqual(500)
  })
})

describe('parsePlaywrightJson, on other reports', () => {
  it('keeps every error of an attempt: the first with its stack, the rest by message', () => {
    const { tests } = parsed(
      reportWith(
        [{ status: 'failed', duration: 5, error: { message: 'one', stack: 'one\n    at a.ts:1:1' }, errors: [{ message: 'one' }, { message: 'two' }] }],
        { status: 'unexpected' },
      ),
    )
    expect(tests[0].attempts[0].errors).toEqual([{ message: 'one', stack: 'one\n    at a.ts:1:1' }, { message: 'two' }])
  })

  it('reads a thrown value that was not an Error', () => {
    const { tests } = parsed(reportWith([{ status: 'failed', duration: 5, error: { value: "'oops'" }, errors: [] }], { status: 'unexpected' }))
    expect(tests[0].attempts[0].errors).toEqual([{ message: "'oops'" }])
  })

  it.each([['interrupted'], [undefined]])('reads a result with status %s as interrupted, not failed', (status) => {
    const { tests } = parsed(reportWith([{ status, duration: 5, errors: [] }], { status: 'skipped' }))
    expect(tests[0].outcome).toBe('skipped')
    expect(tests[0].attempts[0].status).toBe('interrupted')
  })

  it('reads a test that never ran as skipped, with no attempts', () => {
    const { tests } = parsed(reportWith([], { status: 'skipped' }))
    expect(tests[0]).toMatchObject({ outcome: 'skipped', attempts: [] })
  })

  it('keeps a table in a later message, where no code frame follows it', () => {
    const message = 'rows differ:\n  1 | a\n  2 | b\nsee above'
    const { tests } = parsed(reportWith([{ status: 'failed', error: { message: 'one' }, errors: [{ message: 'one' }, { message }] }], { status: 'unexpected' }))
    expect(tests[0].attempts[0].errors[1]).toEqual({ message })
  })

  /** The second error's message and stack, from the one text Playwright writes. */
  const second = (message: string) =>
    parsed(reportWith([{ status: 'failed', error: { message: 'one' }, errors: [{ message: 'one' }, { message }] }], { status: 'unexpected' })).tests[0]
      .attempts[0].errors[1]

  it.each([
    ['with bars', 'Error: rows differ:\n\n| id | name |\n| 1 | a |'],
    ['with numbered rows', 'Error: rows differ:\n\n  1 | a\n  2 | b'],
    ['with a marked row', 'Error: rows differ:\n> 1 | a\n  2 | b'],
    ['right above a code frame', 'Error: rows differ:\n  1 | a', '\n\n  4 | x\n> 5 |   y\n    |   ^\n  6 |'],
  ])('keeps a table %s at the end of a later message', (_, message, frame = '') => {
    expect(second(`${message}${frame}\n    at a.ts:5:3`)).toEqual({ message, stack: `${message}\n    at a.ts:5:3` })
  })

  it('takes the code frame of a file indented with tabs out too', () => {
    const frame = '  4 | \ta\n> 5 | \tb()\n    | \t^\n  6 | }'
    expect(second(`Error: x\n\n${frame}\n    at f (/r/a.ts:5:3)`)).toEqual({ message: 'Error: x', stack: 'Error: x\n    at f (/r/a.ts:5:3)' })
  })

  it('takes a colored code frame and stack apart too, as a run with FORCE_COLOR=1 writes them', () => {
    // The second error of "fails twice in one attempt", from `FORCE_COLOR=1 npx playwright test` (1.65.2).
    const message =
      'Error: second\n\n\u001b[2mexpect(\u001b[22m\u001b[31mreceived\u001b[39m\u001b[2m).\u001b[22mtoBe\u001b[2m(\u001b[22m\u001b[32mexpected\u001b[39m\u001b[2m) // Object.is equality\u001b[22m\n\nExpected: \u001b[32m4\u001b[39m\nReceived: \u001b[31m3\u001b[39m'
    const frame =
      " \u001b[90m 12 |\u001b[39m test(\u001b[32m'fails twice in one attempt'\u001b[39m\u001b[33m,\u001b[39m () \u001b[33m=>\u001b[39m {\n \u001b[90m 13 |\u001b[39m   expect\u001b[33m.\u001b[39msoft(\u001b[35m1\u001b[39m\u001b[33m,\u001b[39m \u001b[32m'first'\u001b[39m)\u001b[33m.\u001b[39mtoBe(\u001b[35m2\u001b[39m)\n\u001b[31m\u001b[1m>\u001b[22m\u001b[39m\u001b[90m 14 |\u001b[39m   expect\u001b[33m.\u001b[39msoft(\u001b[35m3\u001b[39m\u001b[33m,\u001b[39m \u001b[32m'second'\u001b[39m)\u001b[33m.\u001b[39mtoBe(\u001b[35m4\u001b[39m)\n \u001b[90m    |\u001b[39m                            \u001b[31m\u001b[1m^\u001b[22m\u001b[39m\n \u001b[90m 15 |\u001b[39m })\n \u001b[90m 16 |\u001b[39m"
    const at = '    at /home/runner/work/shop/shop/tests/checkout.spec.ts:14:28'
    // The stack comes back without its dim color, as the first error's stack is written.
    expect(second(`${message}\n\n${frame}\n\u001b[2m${at}\u001b[22m`)).toEqual({ message, stack: `${message}\n${at}` })
  })

  it('reads a later message with a very long run of colors at once', () => {
    const message = `Error: x\n${'\u001b['.repeat(100_000)}${'\u001b[1'.repeat(100_000)}y`
    const start = Date.now()
    expect(second(`${message}\n    at a.ts:1:1`).message).toBe(message)
    expect(Date.now() - start).toBeLessThan(1000)
  })

  it('reads a later message with a very long run of spaces at once', () => {
    const message = `Error: x\n${' '.repeat(200_000)}y`
    const start = Date.now()
    expect(second(`${message}\n    at a.ts:1:1`).message).toBe(message)
    // Far above what it takes, and far below the many seconds a slow pattern would.
    expect(Date.now() - start).toBeLessThan(1000)
  })

  it('keeps a later error that is only a stack as it came', () => {
    expect(second('    at a.ts:1:1')).toEqual({ message: '    at a.ts:1:1' })
  })

  it('leaves a time below zero out', () => {
    expect(parsed(reportWith([{ status: 'passed', duration: -1 }])).tests[0].attempts).toEqual([{ status: 'passed', errors: [] }])
  })

  it('names a file the same from Windows, where the suite title has backslashes', () => {
    const text = JSON.stringify({
      stats: {},
      suites: [{ title: 'auth\\a.spec.ts', file: 'auth/a.spec.ts', specs: [{ title: 't', tests: [{ projectName: '', status: 'expected', results: [] }] }] }],
    })
    expect(parsed(text).tests[0].suite).toBe('auth/a.spec.ts')
  })

  it("keeps the run's own errors, such as a failed global setup", () => {
    const text = JSON.stringify({ suites: [], stats: {}, errors: [{ message: 'setup failed', stack: 'setup failed\n    at s.ts:1:1' }] })
    expect(parsed(text)).toEqual({
      format: 'playwright-json',
      tests: [],
      errors: [{ message: 'setup failed', stack: 'setup failed\n    at s.ts:1:1' }],
    })
  })

  it('reads a file that starts with a byte order mark', () => {
    expect(parsed(`\uFEFF${reportWith([])}`).tests).toHaveLength(1)
  })

  it.each([
    ['not JSON', '{', /not valid JSON/],
    ['another tool’s JSON', '{"testResults":[]}', /not a Playwright JSON report/],
    ['null', 'null', /not a Playwright JSON report/],
    ['a list', '[]', /not a Playwright JSON report/],
    ['a suite that is not an object', '{"suites":[1],"stats":{}}', /suites\[0\] must be an object/],
    ['a test with an unknown status', reportWith([], { status: 'odd' }), /suites\[0\]\.specs\[0\]\.tests\[0\]\.status/],
    ['a test whose status is the name of something every object has', reportWith([], { status: 'toString' }), /tests\[0\]\.status is not one Playwright writes: toString/],
    ['suites with no stats', '{"suites":[]}', /not a Playwright JSON report/],
    ['a result with an unknown status', reportWith([{ status: 'odd' }]), /tests\[0\]\.results\[0\]\.status/],
    ['suites nested past any real report', `{"stats":{},"suites":[${'{"title":"","file":"a","suites":['.repeat(20_000)}${']}'.repeat(20_000)}]}`, /nested too deeply/],
    ['results that are not a list', reportWith([], { results: {} }), /tests\[0\]\.results must be an array/],
  ])('refuses %s, saying why', (_, text, message) => {
    const result = parsePlaywrightJson(text)
    expect(result).toEqual({ ok: false, error: expect.stringMatching(message) })
  })
})
