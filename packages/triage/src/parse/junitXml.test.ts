import { describe, expect, it } from 'vitest'
import { parseJUnitXml, parsePlaywrightJson, type ParsedReport } from '../index.ts'
import playwrightJson from '../../fixtures/playwright.json?raw'
import playwrightPlain from '../../fixtures/playwright-junit.xml?raw'
import playwrightRetries from '../../fixtures/playwright-junit-retries.xml?raw'
import vitestXml from '../../fixtures/vitest-junit.xml?raw'

function parsed(text: string): ParsedReport {
  const result = parseJUnitXml(text)
  if (!result.ok) throw new Error(result.error)
  return result.report
}

function find(report: ParsedReport, name: string, project = 'chromium') {
  const found = report.tests.filter((t) => t.name === name && t.project === project)
  expect(found).toHaveLength(1)
  return found[0]
}

const suite = (inner: string, attributes = '') => `<testsuites><testsuite name="s" ${attributes}>${inner}</testsuite></testsuites>`
const onlyTest = (inner: string, attributes = 'name="t" classname="c"') => parsed(suite(`<testcase ${attributes}>${inner}</testcase>`)).tests[0]

describe('parseJUnitXml, on real reports', () => {
  it("agrees with Playwright's JSON on every test and outcome, when the report includes retries", () => {
    const summary = (report: ParsedReport) =>
      report.tests.map((t) => [t.suite, t.project, t.name, t.outcome].join(' | ')).sort()
    const json = parsePlaywrightJson(playwrightJson)
    if (!json.ok) throw new Error(json.error)
    expect(json.report.tests).toHaveLength(14)
    expect(summary(parsed(playwrightRetries))).toEqual(summary(json.report))
  })

  it('keeps each attempt of a flaky test, failed ones first', () => {
    const { attempts } = find(parsed(playwrightRetries), 'cart › passes on retry')
    expect(attempts.map((a) => a.status)).toEqual(['failed', 'passed'])
    expect(attempts[0].errors).toHaveLength(1)
    expect(attempts[0].errors[0]).toMatchObject({ type: 'expect.toBe', message: expect.stringContaining('toBe') })
    expect(attempts[0].errors[0].stack).toMatch(/^Error: expect.*cart\.spec\.ts:\d+:\d+$/s)
    expect(attempts[0].tracePath).toMatch(/-chromium\/trace\.zip$/)
    expect(attempts[1].errors).toEqual([])
    expect(attempts[1].tracePath).toMatch(/-retry1\/trace\.zip$/)
  })

  it('keeps each attempt of a test that failed every time', () => {
    const { attempts } = find(parsed(playwrightRetries), 'cart › totals › fails in webkit only', 'webkit')
    expect(attempts.map((a) => a.status)).toEqual(['failed', 'failed'])
    expect(attempts.map((a) => a.errors[0].message)).toEqual(['total <&>', 'total <&>'])
  })

  it("can't see a retry the report doesn't include: the test reads as passed", () => {
    const test = find(parsed(playwrightPlain), 'cart › passes on retry')
    expect(test.outcome).toBe('passed')
    expect(test.attempts).toHaveLength(1)
  })

  it("reads Vitest's report, whose one hostname is a machine and not a project", () => {
    const report = parsed(vitestXml)
    expect(report.tests.map((t) => [t.suite, t.project, t.name, t.outcome])).toEqual([
      ['totals.test.ts', '', 'totals > adds', 'passed'],
      ['totals.test.ts', '', 'totals > rounds <half> up', 'failed'],
      ['totals.test.ts', '', 'totals > passes on retry', 'passed'],
      ['totals.test.ts', '', 'totals > is skipped', 'skipped'],
    ])
    expect(report.tests[1].attempts[0].errors).toEqual([
      {
        type: 'AssertionError',
        message: 'expected { total: 1 } to deeply equal { total: 2 }',
        stack: expect.stringMatching(/^AssertionError: .*"total": 2,.*totals\.test\.ts:\d+:\d+$/s),
      },
    ])
  })
})

describe('parseJUnitXml, on other reports', () => {
  it('reads a lone testsuite, nested suites, and a test with no class', () => {
    const report = parsed('<testsuite name="outer"><testsuite name="inner"><testcase name="a"/></testsuite><testcase name="b"/></testsuite>')
    expect(report.tests.map((t) => [t.suite, t.name])).toEqual([
      ['inner', 'a'],
      ['outer', 'b'],
    ])
  })

  it('prefers the class to the file, so two classes in one file stay apart', () => {
    expect(onlyTest('', 'name="t" classname="tests.test_cart.TestTotals" file="tests/test_cart.py"').suite).toBe('tests.test_cart.TestTotals')
    expect(onlyTest('', 'name="t" file="tests/test_cart.py"').suite).toBe('tests/test_cart.py')
  })

  it('reads an error as a failure, and several in one test as one attempt', () => {
    const test = onlyTest('<failure message="one">at a</failure><error type="TypeError">two\nat b</error>')
    expect(test.outcome).toBe('failed')
    expect(test.attempts).toHaveLength(1)
    expect(test.attempts[0].errors).toEqual([
      { message: 'one', stack: 'at a' },
      { type: 'TypeError', message: 'two', stack: 'two\nat b' },
    ])
  })

  it('reads a failure that says nothing', () => {
    expect(onlyTest('<failure/>').attempts[0].errors).toEqual([{ message: '(no message)' }])
  })

  it('reads flakyError and rerunError as attempts too', () => {
    expect(onlyTest('<flakyError message="x"/>').outcome).toBe('flaky')
    const rerun = onlyTest('<error message="first"/><rerunError message="second"/>')
    expect(rerun.outcome).toBe('failed')
    expect(rerun.attempts.map((a) => a.errors[0].message)).toEqual(['first', 'second'])
  })

  it("doesn't take a retry's output for the test's own trace", () => {
    const test = onlyTest('<flakyFailure message="x"><system-out>[[ATTACHMENT|a/trace.zip]]</system-out></flakyFailure>')
    expect(test.attempts.map((a) => a.tracePath)).toEqual(['a/trace.zip', undefined])
  })

  it.each([
    ['0.25', 250],
    ['1,234.5', 1234500],
    ['', undefined],
    ['soon', undefined],
    ['-1', undefined],
  ])('reads the time %j as %s ms', (time, durationMs) => {
    expect(onlyTest('', `name="t" time="${time}"`).attempts[0].durationMs).toBe(durationMs)
  })

  it('takes the earliest suite as the start, and a time with no zone as UTC', () => {
    const report = parsed(
      '<testsuites><testsuite name="a" timestamp="2026-12-01T10:00:05Z"/><testsuite name="b" timestamp="2026-12-01T10:00:00"/><testsuite name="c" timestamp="lately"/></testsuites>',
    )
    expect(report.startedAt).toBe('2026-12-01T10:00:00.000Z')
  })

  it('uses the hostname as the project only when it tells copies of a test apart', () => {
    const copies = (a: string, b: string) =>
      parsed(
        `<testsuites><testsuite name="s" hostname="${a}"><testcase name="t"/><testcase name="u"/></testsuite><testsuite name="s" hostname="${b}"><testcase name="t"/></testsuite></testsuites>`,
      ).tests.map((t) => t.project)
    expect(copies('chromium', 'webkit')).toEqual(['chromium', 'chromium', 'webkit'])
    expect(copies('runner-1', 'runner-1')).toEqual(['', '', ''])
  })

  it("keeps a suite's own error", () => {
    expect(parsed(suite('<error message="setup failed">at s</error>')).errors).toEqual([{ message: 'setup failed', stack: 'at s' }])
  })

  it('reads terminal colors a runner left in, which XML does not allow', () => {
    const test = onlyTest('<failure message="&#27;[31mred&#x1B;[39m">\u001b[2mdim</failure>')
    expect(test.attempts[0].errors[0]).toEqual({ message: '[31mred[39m', stack: '[2mdim' })
  })

  it.each([
    ['a cut-off file', '<testsuites><testsuite name="s">', /not valid XML/],
    ['mismatched tags', '<testsuites></testsuite>', /not valid XML/],
    ['another kind of XML', '<html></html>', /not a JUnit XML report.*<html>/],
    ['an empty file', '', /not valid XML/],
    ['a test with no name', suite('<testcase classname="c"/>'), /testcase.*no name/],
    ['entities a file defines', '<!DOCTYPE t [<!ENTITY a "aaaa">]><testsuite name="&a;"/>', /not valid XML/],
  ])('refuses %s, saying why', (_, text, message) => {
    expect(parseJUnitXml(text)).toEqual({ ok: false, error: expect.stringMatching(message) })
  })
})
