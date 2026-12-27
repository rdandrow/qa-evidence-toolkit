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
    expect(json.report.tests).toHaveLength(20)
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

  it("can't see a retry the report doesn't include: the test reads as passed, with the passing try's trace", () => {
    const test = find(parsed(playwrightPlain), 'cart › passes on retry')
    expect(test.outcome).toBe('passed')
    expect(test.attempts).toHaveLength(1)
    expect(test.attempts[0].tracePath).toMatch(/-retry1\/trace\.zip$/)
  })

  it("names Playwright's project the same when the report has only one", () => {
    const start = playwrightRetries.indexOf('<testsuite name=')
    const next = playwrightRetries.indexOf('<testsuite name=', start + 1)
    const one = `${playwrightRetries.slice(0, next)}</testsuites>`
    expect(new Set(parsed(one).tests.map((t) => t.project))).toEqual(new Set(['chromium']))
  })

  it("keeps a title of the test's own that starts like a project", () => {
    const own = playwrightRetries.replace('name="comes from a helper"', 'name="[chromium] comes from a helper"')
    expect(find(parsed(own), '[chromium] comes from a helper').outcome).toBe('passed')
  })

  it("names Playwright's files the same from Windows, and leaves another runner's names alone", () => {
    const windows = playwrightRetries.replaceAll('"cart.spec.ts"', '"auth\\cart.spec.ts"')
    expect(new Set(parsed(windows).tests.map((t) => t.suite))).toEqual(new Set(['auth/cart.spec.ts', 'checkout.spec.ts']))
    expect(onlyTest('', 'name="t" classname="App\\CartTest"').suite).toBe('App\\CartTest')
  })

  it('takes the project out of the name, where Playwright was told to put it there too', () => {
    const named = playwrightRetries.replaceAll(/(<testsuite [^>]*hostname="(\w+)".*?<\/testsuite>)/gs, (block, _, project) =>
      block.replaceAll('<testcase name="', `<testcase name="[${project}] `),
    )
    expect(named).toContain('name="[webkit] cart')
    expect(parsed(named).tests).toEqual(parsed(playwrightRetries).tests)
  })

  it("reads Vitest's report, whose one hostname is a machine and not a project", () => {
    const report = parsed(vitestXml)
    expect(report.tests.map((t) => [t.suite, t.project, t.name, t.outcome])).toEqual([
      ['totals.test.ts', '', 'totals > adds', 'passed'],
      ['totals.test.ts', '', 'totals > rounds <half> up', 'failed'],
      ['totals.test.ts', '', 'totals > passes on retry', 'passed'],
      ['totals.test.ts', '', 'totals > is skipped', 'skipped'],
      ['unhandled.test.ts', '', 'passes, and leaves an error behind', 'passed'],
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
  it("keeps Vitest's unhandled errors as the run's, not as tests named after them", () => {
    expect(parsed(vitestXml).errors).toEqual([
      { type: 'Error', message: 'connect ECONNREFUSED 127.0.0.1:53211', stack: expect.stringContaining('unhandled.test.ts:') },
    ])
  })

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

  it('gives a failed test the trace of its first try, whose error it reports', () => {
    const test = onlyTest('<failure message="x"/><system-out>[[ATTACHMENT|a/trace.zip]]\n[[ATTACHMENT|a-retry1/trace.zip]]</system-out>')
    expect(test.attempts[0].tracePath).toBe('a/trace.zip')
  })

  it('takes only a whole line in the form Playwright writes for a trace', () => {
    const output = 'saved to the disk/trace.zip]]\n[[ATTACHMENT|a/trace.zip, cut off\n[[ATTACHMENT|a/trace.zip!!'
    expect(onlyTest(`<system-out>${output}</system-out>`).attempts[0].tracePath).toBeUndefined()
  })

  it('finds a trace after a very long line of unfinished attachment marks, at once', () => {
    const start = Date.now()
    const test = onlyTest(`<system-out>${'[[ATTACHMENT|'.repeat(50_000)}\n[[ATTACHMENT|my [app]/trace.zip]]\n[[ATTACHMENT|a/not-a-trace.zip]]</system-out>`)
    expect(test.attempts[0].tracePath).toBe('my [app]/trace.zip')
    expect(Date.now() - start).toBeLessThan(1000)
  })

  it.each([
    ['0.25', 250],
    ['0', 0],
    ['1,234.5', 1234500],
    ['', undefined],
    ['soon', undefined],
    ['-1', undefined],
    ['Infinity', undefined],
    ['1e400', undefined],
    ['1e305', undefined],
    ['12abc', undefined],
    ['1.2.3', undefined],
    ['2.5e-3', 2.5],
  ])('reads the time %j as %s ms', (time, durationMs) => {
    expect(onlyTest('', `name="t" time="${time}"`).attempts[0].durationMs).toBe(durationMs)
  })

  it.each([
    ['2026-12-01 10:00:00', '2026-12-01T10:00:00.000Z'],
    ['2026-12-01T10:00:00.123456', '2026-12-01T10:00:00.123Z'],
    ['2026-12-01T10:00:00+02:00', '2026-12-01T08:00:00.000Z'],
    ['2026-13-01T10:00:00', undefined],
    ['2026-02-30T10:00:00', undefined],
    ['2028-02-29T10:00:00', '2028-02-29T10:00:00.000Z'],
    ['2026-12-31T24:00:00', '2027-01-01T00:00:00.000Z'],
    ['run 1', undefined],
    ['', undefined],
  ])('reads the timestamp %j as %s', (timestamp, startedAt) => {
    expect(parsed(suite('', `timestamp="${timestamp}"`)).startedAt).toBe(startedAt)
  })

  it('keeps a test whose name is empty', () => {
    expect(onlyTest('', 'name="" classname="c"').name).toBe('')
  })

  it('takes the earliest suite as the start, and a time with no zone as UTC', () => {
    const report = parsed(
      '<testsuites><testsuite name="a" timestamp="2026-12-01T10:00:05Z"/><testsuite name="b" timestamp="2026-12-01T10:00:00"/><testsuite name="c" timestamp="lately"/></testsuites>',
    )
    expect(report.startedAt).toBe('2026-12-01T10:00:00.000Z')
  })

  it("never takes another runner's hostname, a machine, for a project", () => {
    const report = parsed(
      '<testsuites><testsuite name="s" hostname="runner-a"><testcase name="t" classname="C"/></testsuite><testsuite name="s" hostname="runner-b"><testcase name="t" classname="C"/></testsuite></testsuites>',
    )
    expect(report.tests.map((t) => t.project)).toEqual(['', ''])
    const withId = '<testsuites id="7"><testsuite name="s" hostname="runner-a"><testcase name="t" classname="C"/></testsuite></testsuites>'
    expect(parsed(withId).tests[0].project).toBe('')
  })

  it("doesn't take a report with no hostnames for Playwright's, whatever else matches", () => {
    const report = parsed('<testsuites id="7"><testsuite name="App\\CartTest"><testcase name="t" classname="App\\CartTest"/></testsuite></testsuites>')
    expect(report.tests[0]).toMatchObject({ suite: 'App\\CartTest', project: '' })
  })

  it('reads a test with only reruns, and no first failure, as failed', () => {
    const test = onlyTest('<rerunFailure message="again"/>')
    expect(test.outcome).toBe('failed')
    expect(test.attempts.map((a) => [a.status, a.errors[0].message])).toEqual([['failed', 'again']])
  })

  it("keeps a suite's own error", () => {
    expect(parsed(suite('<error message="setup failed">at s</error>')).errors).toEqual([{ message: 'setup failed', stack: 'at s' }])
  })

  it('reads terminal colors a runner left in, which XML does not allow', () => {
    const test = onlyTest('<failure message="&#27;[31mred&#x1B;[39m">\u001b[2mdim</failure>')
    expect(test.attempts[0].errors[0]).toEqual({ message: '[31mred[39m', stack: '[2mdim' })
  })

  it.each(['\uFFFF', '\uFFFE', '\uD800', '&#xFFFF;', '&#65534;', '&#xD800;', '&#0;', '&#x110000;'])('reads a report holding %j, leaving it out', (bad) => {
    expect(onlyTest(`<failure message="a${bad}b"/>`).attempts[0].errors[0].message).toBe('ab')
  })

  it('keeps characters XML allows, written as they are or as references', () => {
    expect(onlyTest('<failure message="😀&#x1F600;&#9;&#65;"/>').attempts[0].errors[0].message).toBe('😀😀\tA')
  })

  it.each([
    ['suites nested past any real report', '<testsuite>'.repeat(20_000) + '</testsuite>'.repeat(20_000), /nested too deeply/],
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
