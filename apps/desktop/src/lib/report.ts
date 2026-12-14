import {
  ENVIRONMENT_FIELDS,
  FINDING_SCHEMA_VERSION,
  exportMarkdown,
  type Attachment,
  type ExportFile,
  type Environment,
  type Finding,
} from '@qa-evidence-toolkit/core'
import { NO_CHOICES, redactReport, type ReportChoices, type ReviewItem } from './redactionReview'

/**
 * The Report module's logic (suite handoff, step 11(b)): a report is a `Finding` being written,
 * and what it shows is always the redacted Markdown, the same text an export writes.
 */

/** What a report with no title yet is called in the preview: the model requires a title. */
export const UNTITLED = 'Untitled report'

/** A report with nothing written in it, for starting one without a comparison. */
export function blankReport(id: string, now: Date): Finding {
  const time = now.toISOString()
  return {
    schemaVersion: FINDING_SCHEMA_VERSION,
    id,
    title: '',
    summary: '',
    createdAt: time,
    updatedAt: time,
    environment: {},
    steps: [],
    expected: '',
    actual: '',
    notes: '',
    attachments: [],
    redactions: [],
  }
}

/** The attachments Compare makes: these are replaced when the comparison is brought in again. */
const fromCompare = (attachment: Attachment) =>
  attachment.kind === 'screenshot' || attachment.kind === 'annotated-image'

/**
 * `draft` with the comparison's images in place of the ones it had from Compare, first, and
 * everything written in it kept. The comparison's title is taken only while the report has none.
 */
export function withComparison(draft: Finding, comparison: Finding): Finding {
  return {
    ...draft,
    title: draft.title.trim() ? draft.title : comparison.title,
    attachments: [...comparison.attachments.filter(fromCompare), ...draft.attachments.filter((a) => !fromCompare(a))],
  }
}

/** `environment` with each empty field filled from `detected`; the same object when none is. */
export function fillEnvironment(environment: Environment, detected: Environment): Environment {
  const filled = ENVIRONMENT_FIELDS.filter((field) => !environment[field]?.trim() && detected[field]?.trim())
  if (filled.length === 0) return environment
  return { ...environment, ...Object.fromEntries(filled.map((field) => [field, detected[field]])) }
}

export interface ReportPreview {
  /** The redacted Markdown: what Copy and Export give out. */
  markdown: string
  /** The attachments an export writes beside it, redacted as it is. */
  files: ExportFile[]
  /** How many secrets were redacted in it. */
  matches: number
  /** Each placeholder the redaction wrote, once: only these are highlighted. */
  placeholders: string[]
  /** Every value the rules found, redacted or kept, for the redaction review. */
  items: ReviewItem[]
}

/** The report as it would go out: redacted as the person chose, then written as Markdown. */
export function reportPreview(draft: Finding, choices: ReportChoices = NO_CHOICES): ReportPreview {
  const { finding, matches, items } = redactReport({ ...draft, title: draft.title.trim() ? draft.title : UNTITLED }, choices)
  const { markdown, files } = exportMarkdown(finding)
  return {
    markdown,
    files,
    matches: matches.length,
    placeholders: [...new Set(matches.map((match) => match.placeholder))],
    items,
  }
}

export interface PreviewSegment {
  text: string
  /** A placeholder that stands for something redacted. */
  redacted: boolean
}

// What the redaction engine writes in place of a secret (`redact.ts`): as it is, or with both
// brackets escaped, as Markdown link text has them (an attachment's name).
const PLACEHOLDER = /\\\[(REDACTED:[a-z0-9-]{1,64}-\d{1,9})\\\]|\[(REDACTED:[a-z0-9-]{1,64}-\d{1,9})\]/g

/**
 * `markdown` cut into plain text and the placeholders in `placeholders`, for the preview to
 * highlight. Text shaped like a placeholder that the redaction didn't write (pasted from an
 * earlier report) stays plain.
 */
export function previewSegments(markdown: string, placeholders: readonly string[]): PreviewSegment[] {
  const written = new Set(placeholders)
  const segments: PreviewSegment[] = []
  let from = 0
  for (const match of markdown.matchAll(PLACEHOLDER)) {
    if (!written.has(`[${match[1] ?? match[2]}]`)) continue
    if (match.index > from) segments.push({ text: markdown.slice(from, match.index), redacted: false })
    segments.push({ text: match[0], redacted: true })
    from = match.index + match[0].length
  }
  if (from < markdown.length || segments.length === 0) segments.push({ text: markdown.slice(from), redacted: false })
  return segments
}
