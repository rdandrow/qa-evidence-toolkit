import { describe, expect, it } from 'vitest'
import { parseReport } from '../index.ts'
import playwrightJson from '../../fixtures/playwright.json?raw'
import vitestXml from '../../fixtures/vitest-junit.xml?raw'

describe('parseReport', () => {
  it.each([
    ['playwright-json', playwrightJson],
    ['junit-xml', vitestXml],
    ['junit-xml', `\uFEFF\n  ${'<testsuites/>'}`],
  ])('recognizes %s by its content', (format, text) => {
    expect(parseReport(text)).toMatchObject({ ok: true, report: { format } })
  })

  it.each(['', '   ', 'hello', '[1]'])('refuses %j', (text) => {
    expect(parseReport(text)).toEqual({ ok: false, error: expect.stringMatching(/neither JUnit XML nor a Playwright JSON report/) })
  })
})
