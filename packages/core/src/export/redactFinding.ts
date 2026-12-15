/**
 * The one way into an exporter (suite handoff, section 11: "no exporter can be reached with
 * unredacted text"). `redactFinding` returns a `RedactedFinding`, and every exporter takes only
 * that: the type says so, and `isRedactedFinding` checks it at run time too, since a cast or a
 * copy gets past a type. The finding it returns is frozen, so it can't be changed after it was
 * redacted, and it holds only the model's own fields, so text in an unknown key can't ride along
 * into a JSON export.
 */

import { validateFinding, type Attachment, type Finding, type RedactionRecord } from '../finding.ts'
import { jsonText } from '../redaction/jsonShape.ts'
import { redactTexts, summarizeRedactions, type RedactOptions, type RedactionMatch, type TextShape } from '../redaction/redact.ts'

declare const redacted: unique symbol

/** A finding that went through `redactFinding`, and is frozen. */
export type RedactedFinding = Finding & { readonly [redacted]: true }

/** A match, and where in the finding it was: `title`, `steps[1]`, `attachments[0].text`. */
export interface FieldMatch extends RedactionMatch {
  field: string
}

export interface RedactedReport {
  finding: RedactedFinding
  /** Every match, in field order, then by position: what a redaction preview shows. */
  matches: FieldMatch[]
}

const issued = new WeakSet<object>()

/** True only for a finding `redactFinding` returned: not a copy, and not one rebuilt from JSON. */
export function isRedactedFinding(value: unknown): value is RedactedFinding {
  return typeof value === 'object' && value !== null && issued.has(value)
}

/** For an exporter's first line: refuses anything `redactFinding` didn't return. */
export function requireRedacted(value: unknown, exporter: string): asserts value is RedactedFinding {
  if (!isRedactedFinding(value)) {
    throw new TypeError(`${exporter} takes only a finding returned by redactFinding`)
  }
}

/**
 * Redacts every field a person or a file puts text in (the id, title, summary, environment,
 * steps, expected, actual, notes, and each attachment's name, text and link), as one text for
 * numbering: a value reads the same everywhere in the report. A HAR that is JSON is still JSON
 * afterwards (`jsonText`): the rules read what its strings say, not how JSON writes them, and
 * only the insides of strings, and whole numbers, are replaced. Timestamps, severity and image
 * data are left as they are (text redaction can't see into a screenshot); an image's type is
 * read too, and becomes `x-redacted` when a rule matches in it. The new counts are added to the
 * redactions the finding already records.
 *
 * The input is checked with `validateFinding` first (a version 1 finding is upgraded), and an
 * invalid one is refused with an error that lists the problems.
 */
export function redactFinding(input: Finding, options: RedactOptions = {}): RedactedReport {
  const valid = validateFinding(input)
  if (!valid.ok) {
    const problems = valid.errors.map((e) => (e.path ? `${e.path}: ${e.message}` : e.message))
    throw new Error(`redactFinding: not a valid finding (${problems.join('; ')})`)
  }
  const finding = valid.finding

  // Every text field, as a path and a way to write its redacted text back into `finding`,
  // which is validateFinding's own copy.
  const fields: Field[] = []
  const add: Add = (path, text, set, at = 0, shape) => fields.push({ path, text, set, at, shape })

  add('id', finding.id, (t) => (finding.id = t))
  add('title', finding.title, (t) => (finding.title = t))
  add('summary', finding.summary, (t) => (finding.summary = t))
  for (const [key, value] of Object.entries(finding.environment)) {
    if (value !== undefined) add(`environment.${key}`, value, (t) => (finding.environment[key as keyof Finding['environment']] = t))
  }
  finding.steps.forEach((step, i) => add(`steps[${i}]`, step, (t) => (finding.steps[i] = t)))
  add('expected', finding.expected, (t) => (finding.expected = t))
  add('actual', finding.actual, (t) => (finding.actual = t))
  add('notes', finding.notes, (t) => (finding.notes = t))
  finding.attachments.forEach((attachment, i) => addAttachment(attachment, `attachments[${i}]`, add))

  const results = redactTexts(
    fields.map((f) => f.text),
    options,
    fields.map((f) => f.shape),
  )
  const matches: FieldMatch[] = []
  results.forEach((result, i) => {
    fields[i].set(result.text, result.matches)
    const { path, at } = fields[i]
    const where = typeof at === 'number' ? (index: number) => index + at : at
    for (const m of result.matches) matches.push({ field: path, ...m, start: where(m.start), end: where(m.end) })
  })
  finding.redactions = addCounts(finding.redactions, summarizeRedactions(matches))

  const out = deepFreeze(finding) as RedactedFinding
  issued.add(out)
  return { finding: out, matches }
}

/**
 * A text field: its path, the text the rules read, and how to write the redacted text back
 * (given that text redacted, and the matches in it). `at` is where the text is in the field,
 * when it isn't the field as written: where it starts (an image's type in its data URL), or
 * where each of its positions is (a HAR's JSON, read without its escapes).
 */
interface Field {
  path: string
  text: string
  set: (text: string, matches: readonly RedactionMatch[]) => void
  at: number | ((index: number) => number)
  /** For a text that must keep its form: a HAR's JSON. */
  shape?: TextShape
}
type Add = (path: string, text: string, set: Field['set'], at?: Field['at'], shape?: TextShape) => void

const IMAGE_PREFIX = 'data:image/'
/** What an image's type becomes when a rule matched in it: a placeholder isn't a media type. */
const REDACTED_IMAGE_TYPE = 'x-redacted'

function addAttachment(attachment: Attachment, path: string, add: Add): void {
  add(`${path}.name`, attachment.name, (t) => (attachment.name = t))
  switch (attachment.kind) {
    case 'har': {
      // A HAR that isn't JSON is plain text, like a log: there's no JSON to break.
      const json = jsonText(attachment.text)
      if (json) add(`${path}.text`, json.said, (_, found) => (attachment.text = json.replace(found)), json.written, json.shape)
      else add(`${path}.text`, attachment.text, (t) => (attachment.text = t))
      return
    }
    case 'log':
      add(`${path}.text`, attachment.text, (t) => (attachment.text = t))
      return
    case 'trace-link':
      // Like any text, so `deny` reaches it as it does every other field; validateFinding takes
      // the result back however much of it was redacted.
      add(`${path}.url`, attachment.url, (t) => (attachment.url = t))
      return
    case 'screenshot':
    case 'annotated-image': {
      // Everything before the payload is text a file can supply. Parameters (`;name=…`) are
      // dropped, all but the encoding, and aren't counted as matches. The type is read by the
      // rules like any field (`data:image/<an access key>` is a valid data URL), and replaced
      // whole when one matches. The image itself isn't redacted (see the README).
      const comma = attachment.dataUrl.indexOf(',')
      const [type, ...params] = attachment.dataUrl.slice(IMAGE_PREFIX.length, comma).split(';')
      const rest = `${params.at(-1)?.toLowerCase() === 'base64' ? ';base64' : ''}${attachment.dataUrl.slice(comma)}`
      attachment.dataUrl = `${IMAGE_PREFIX}${type}${rest}`
      add(
        `${path}.dataUrl`,
        type,
        (t) => {
          if (t !== type) attachment.dataUrl = `${IMAGE_PREFIX}${REDACTED_IMAGE_TYPE}${rest}`
        },
        IMAGE_PREFIX.length,
      )
    }
  }
}

/** `before` with `more`'s counts added: rules already there keep their place, new ones follow. */
function addCounts(before: readonly RedactionRecord[], more: readonly RedactionRecord[]): RedactionRecord[] {
  const counts = new Map<string, number>()
  for (const { ruleId, count } of [...before, ...more]) counts.set(ruleId, (counts.get(ruleId) ?? 0) + count)
  return [...counts].map(([ruleId, count]) => ({ ruleId, count }))
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const child of Object.values(value)) deepFreeze(child)
    Object.freeze(value)
  }
  return value
}
