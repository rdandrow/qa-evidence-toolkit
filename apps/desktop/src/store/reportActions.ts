import type { Environment, Finding } from '@qa-evidence-toolkit/core'
import { detectEnvironment } from '../lib/environment'
import { blankReport, fillEnvironment, reportPreview } from '../lib/report'
import { useAppViewStore } from './appView'
import { comparisonFindingStub, markupLeftOut } from './comparisonExport'
import { useNoticeStore } from './notice'
import { useReportStore } from './report'

export const MARKUP_LEFT_OUT_OF_REPORT = 'Markup on an empty panel was left out of the report’s image.'
export const NO_COMPARISON = 'There’s no comparison to report yet. Wait for the images to finish loading.'

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** This machine's environment, or nothing when it can't be read: a report starts either way. */
const detectOrNothing = (detect: () => Promise<Environment>) => detect().catch((): Environment => ({}))

/**
 * Starts `report` with the environment filled in. A report already started keeps the
 * environment it has (`withComparison`), as the person left it.
 */
function begin(report: Finding, detected: Environment) {
  useReportStore.getState().start({ ...report, environment: fillEnvironment(report.environment, detected) })
  useAppViewStore.getState().setView('report')
}

/**
 * "Start report" in Compare: the comparison as it is now goes to Report, as a new report or into
 * the one already started (its images replaced, its writing kept). Says in the header when there's
 * nothing to take.
 */
export async function startReportFromComparison(detect = detectEnvironment): Promise<void> {
  const { show, clear } = useNoticeStore.getState()
  let comparison: Finding | null
  try {
    // Drawn now, before waiting on anything: the comparison as it was when the button was pressed.
    comparison = comparisonFindingStub()
  } catch (error) {
    show(`Couldn't start the report: ${reason(error)}`, 'error')
    return
  }
  if (!comparison) {
    show(NO_COMPARISON, 'error')
    return
  }
  // Asked now, as an export asks: drawing the stub committed any open text edit. Only a
  // message hangs on it, so a failure to tell doesn't stop the report.
  let leftOut = false
  try {
    leftOut = markupLeftOut()
  } catch {
    leftOut = false
  }
  clear()
  begin(comparison, await detectOrNothing(detect))
  if (leftOut) show(MARKUP_LEFT_OUT_OF_REPORT, 'info')
}

/** A report with no comparison in it, from Report's empty state. */
export async function startBlankReport(
  detect = detectEnvironment,
  now = new Date(),
  id: string = crypto.randomUUID(),
): Promise<void> {
  const report = blankReport(id, now)
  begin(report, await detectOrNothing(detect))
}

/**
 * Copies the report as Markdown, redacted as the preview shows it. Made from the report as it is
 * now, not from the preview, which can be a key press behind.
 */
export async function copyReportMarkdown(clipboard: Clipboard = navigator.clipboard) {
  const { show, clear } = useNoticeStore.getState()
  const { draft, markSent } = useReportStore.getState()
  if (!draft) return
  clear()
  try {
    await clipboard.writeText(reportPreview(draft).markdown)
  } catch (error) {
    show(`Couldn't copy the report: ${reason(error)}`, 'error')
    return
  }
  markSent(draft)
  show('Copied the report as Markdown', 'info')
}
