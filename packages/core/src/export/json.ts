/**
 * The JSON exporter (suite handoff, section 8): the whole redacted finding, images included, as a
 * file `validateFinding` reads back. It takes only a `RedactedFinding`.
 */

import { requireRedacted, type RedactedFinding } from './redactFinding.ts'

export function exportJson(finding: RedactedFinding): string {
  requireRedacted(finding, 'exportJson')
  return `${JSON.stringify(finding, null, 2)}\n`
}
