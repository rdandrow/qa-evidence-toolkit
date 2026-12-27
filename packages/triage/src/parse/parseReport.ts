import type { ParseResult } from '../report.ts'
import { parseJUnitXml } from './junitXml.ts'
import { parsePlaywrightJson } from './playwrightJson.ts'

/** Reads a report in either format, told apart by how it starts and not by its file name. */
export function parseReport(text: string): ParseResult {
  // `trimStart` takes a byte order mark too.
  const content = text.trimStart()
  if (content.startsWith('<')) return parseJUnitXml(content)
  if (content.startsWith('{')) return parsePlaywrightJson(content)
  return { ok: false, error: 'neither JUnit XML nor a Playwright JSON report' }
}
