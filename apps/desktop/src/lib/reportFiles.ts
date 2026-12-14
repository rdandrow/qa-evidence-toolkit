import { trimHar, type TextAttachment } from '@qa-evidence-toolkit/core'
import { MOST_REPORT_FILES } from './desktopApp'

/**
 * Logs and HAR files for a report (suite handoff, section 7.2): added with "Add log" and "Add
 * HAR", or dropped on Report. A HAR is trimmed first (`trimHar`, the owner's choice of fields),
 * and redaction then runs on the text like every other field.
 */

/**
 * The most text one attachment holds, after a HAR is trimmed. Every key press redacts the whole
 * report again (about 45 ms per MB, once more for each reading a kept value
 * needs: two usually, at most `MAX_READINGS` in `redactionReview.ts`), so this keeps typing quick.
 * The owner's choice (suite handoff, section 4, 2026-12-14).
 */
export const MAX_TEXT_BYTES = 2 * 1024 * 1024
const LIMIT = '2 MB'

/**
 * The largest HAR file read at all: trimming keeps a small part of one, but the whole file is
 * read and parsed first. The owner's choice (suite handoff, section 4, 2026-12-14).
 */
export const MAX_HAR_BYTES = 100 * 1024 * 1024
const HAR_LIMIT = `${MAX_HAR_BYTES / 1024 / 1024} MB`

/** The most attachments a report holds: the desktop app saves `report.md` and at most this many beside it. */
export const MAX_ATTACHMENTS = MOST_REPORT_FILES - 1

/** What the header says when a report is full. */
export const REPORT_FULL = `A report holds at most ${MAX_ATTACHMENTS} attachments.`

export type ReportFileKind = 'har' | 'log' | 'image'

const IMAGE_EXTENSIONS = /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i

/** What a file is to a report: a HAR, a log, a screenshot (which goes in Compare), or nothing it takes. */
export function reportFileKind(file: File): ReportFileKind | null {
  const name = file.name.toLowerCase()
  if (name.endsWith('.har')) return 'har'
  if (name.endsWith('.log') || name.endsWith('.txt') || file.type === 'text/plain') return 'log'
  if (file.type.startsWith('image/') || IMAGE_EXTENSIONS.test(name)) return 'image'
  return null
}

const bytes = (text: string) => new TextEncoder().encode(text).length

const tooLarge = (name: string) => new Error(`${name} is larger than ${LIMIT}. Add the part that shows the problem.`)

/** Throws, saying what's too large, when `text` is over the limit. */
export function withinLimit(name: string, text: string): void {
  if (bytes(text) > MAX_TEXT_BYTES) throw tooLarge(name)
}

/** `file` as a report attachment, or an error that says why it can't be one. */
export async function readReportFile(file: File): Promise<TextAttachment> {
  const kind = reportFileKind(file)
  if (kind === 'image') throw new Error(`${file.name} is an image. Screenshots go in Compare.`)
  if (kind === null) {
    throw new Error(`${file.name} can’t be added. A report takes logs (.log, .txt) and HAR files (.har).`)
  }
  // Not read at all when it's already too large: a log of hundreds of MB would stall the page.
  if (kind === 'log' && file.size > MAX_TEXT_BYTES) throw tooLarge(file.name)
  if (kind === 'har' && file.size > MAX_HAR_BYTES) {
    throw new Error(`${file.name} is larger than ${HAR_LIMIT}. Save a HAR of only the requests that show the problem.`)
  }
  const text = await file.text()
  if (kind === 'log') {
    withinLimit(file.name, text)
    return { kind, name: file.name, text }
  }
  let trimmed: string
  try {
    trimmed = trimHar(text)
  } catch (error) {
    throw new Error(`${file.name}: ${error instanceof Error ? error.message : String(error)}`)
  }
  withinLimit(file.name, trimmed)
  return { kind, name: file.name, text: trimmed }
}

/** A name for a pasted log that no attachment has: `pasted-log-1.txt`, then 2, and so on. */
export function nextLogName(names: readonly string[]): string {
  for (let n = 1; ; n++) {
    const name = `pasted-log-${n}.txt`
    if (!names.includes(name)) return name
  }
}
