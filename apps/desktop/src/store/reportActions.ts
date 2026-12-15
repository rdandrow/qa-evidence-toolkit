import type { Environment, Finding } from '@qa-evidence-toolkit/core'
import { detectEnvironment } from '../lib/environment'
import { blankReport, fillEnvironment, reportPreview } from '../lib/report'
import { downloadBlob } from '../lib/canvasExport'
import { desktopApp } from '../lib/desktopApp'
import { encodePng, reportFileList, reportFolderName, withPngImages, zipReport } from '../lib/reportExport'
import { MAX_ATTACHMENTS, nextLogName, readReportFile, REPORT_FULL, withinLimit } from '../lib/reportFiles'
import { useAppViewStore } from './appView'
import { savedList } from './keepList'
import { comparisonFindingStub, markupLeftOut } from './comparisonExport'
import { useNoticeStore } from './notice'
import { useReportStore } from './report'

export const MARKUP_LEFT_OUT_OF_REPORT = 'Markup on an empty panel was left out of the report’s image.'
export const MACHINE_UNKNOWN = 'This machine didn’t say what it runs. Type the OS and browser in.'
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
 * now, not from the preview, which can be a key press behind. Gives whether it was copied, for
 * the button to say so.
 */
export async function copyReportMarkdown(clipboard: Clipboard = navigator.clipboard): Promise<boolean> {
  const { show, clear } = useNoticeStore.getState()
  const { draft, kept, markSent } = useReportStore.getState()
  if (!draft) return false
  clear()
  try {
    await clipboard.writeText(reportPreview(draft, { kept, list: savedList() }).markdown)
  } catch (error) {
    show(`Couldn't copy the report: ${reason(error)}`, 'error')
    return false
  }
  markSent(draft, kept)
  show('Copied the report as Markdown', 'info')
  return true
}

/**
 * Exports the report: `report.md` and each attachment, redacted as the preview shows it, with
 * every image drawn again as a PNG. The desktop app writes them in a folder the person names; a
 * browser downloads them as one `.zip`. Made from the report as it was when Export was pressed.
 */
export async function exportReport(now = new Date(), encode = encodePng, download = downloadBlob): Promise<void> {
  // A second press while the images are drawn, or the dialog is up, would export twice.
  if (exporting) return
  exporting = true
  try {
    await exportOnce(now, encode, download)
  } finally {
    exporting = false
  }
}

let exporting = false

async function exportOnce(now: Date, encode: typeof encodePng, download: typeof downloadBlob): Promise<void> {
  const { show, clear } = useNoticeStore.getState()
  // Read before anything is awaited: typing on while the images are drawn isn't in this export.
  const { draft, kept, markSent } = useReportStore.getState()
  if (!draft) return
  const choices = { kept, list: savedList() }
  const folder = reportFolderName(now)
  clear()
  try {
    const files = reportFileList(reportPreview(await withPngImages(draft, encode), choices))
    const app = desktopApp()
    if (app) {
      const result = await app.saveReport(folder, files)
      if (result.status === 'cancelled') return
      if (result.status === 'failed') throw new Error(result.reason)
      markSent(draft, kept)
      show(`Exported ${result.name}`, 'info')
      return
    }
    download(new Blob([zipReport(folder, files)], { type: 'application/zip' }), `${folder}.zip`)
    markSent(draft, kept)
    show(`Exported ${folder}.zip`, 'info')
  } catch (error) {
    show(`Couldn't export the report: ${reason(error)}`, 'error')
  }
}

const FIELD_NAMES = { os: 'OS', browser: 'browser', appVersion: 'app version', build: 'build', url: 'URL' } as const

/**
 * "Use this machine": the OS (and in a browser, the browser) set from this machine, over what
 * was typed, with a word in the header about what it set. The rest of the environment is the
 * tested app's, and stays.
 */
export async function setEnvironmentFromMachine(detect = detectEnvironment): Promise<void> {
  const { show } = useNoticeStore.getState()
  const detected = await detectOrNothing(detect)
  const told = (Object.keys(FIELD_NAMES) as (keyof Environment)[]).filter((field) => detected[field]?.trim())
  if (told.length === 0) {
    show(MACHINE_UNKNOWN, 'error')
    return
  }
  useReportStore.getState().setFromMachine(detected)
  show(`Set the ${told.map((field) => FIELD_NAMES[field]).join(' and ')} from this machine`, 'info')
}

/** "a", "a and b", "a, b and c". */
const listed = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

/**
 * Adds logs and HAR files to the report (a HAR trimmed first), from "Add log", "Add HAR" or a
 * drop on Report. Each that can be added is; the header says which, and why any other wasn't.
 */
export async function addReportFiles(files: readonly File[]): Promise<void> {
  if (!useReportStore.getState().draft) return
  const results = await Promise.allSettled(files.map(readReportFile))
  const added: string[] = []
  const problems: string[] = []
  const leftOut: string[] = []
  for (const result of results) {
    if (result.status === 'rejected') problems.push(reason(result.reason))
    // Counted as each is added: the report may have changed while the files were read.
    else if ((useReportStore.getState().draft?.attachments.length ?? 0) >= MAX_ATTACHMENTS) leftOut.push(result.value.name)
    else {
      useReportStore.getState().addAttachment(result.value)
      added.push(result.value.name)
    }
  }
  if (leftOut.length > 0) problems.push(`${REPORT_FULL.slice(0, -1)}: ${listed(leftOut)} ${leftOut.length === 1 ? 'wasn’t' : 'weren’t'} added.`)
  const { show } = useNoticeStore.getState()
  if (problems.length === 0) show(`Added ${listed(added)}`, 'info')
  else show([...(added.length > 0 ? [`Added ${listed(added)}.`] : []), ...problems].join(' '), 'error')
}

/** Adds pasted text (console output) as a log. False, with a word in the header, when it can't. */
export function addPastedLog(text: string): boolean {
  const { draft, addAttachment } = useReportStore.getState()
  const { show } = useNoticeStore.getState()
  if (!draft || !text.trim()) return false
  if (draft.attachments.length >= MAX_ATTACHMENTS) {
    show(`${REPORT_FULL} Remove one to add another.`, 'error')
    return false
  }
  try {
    withinLimit('The pasted log', text)
  } catch (error) {
    show(reason(error), 'error')
    return false
  }
  const name = nextLogName(draft.attachments.map((attachment) => attachment.name))
  addAttachment({ kind: 'log', name, text })
  show(`Added ${name}`, 'info')
  return true
}
