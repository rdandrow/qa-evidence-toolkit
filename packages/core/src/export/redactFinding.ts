/**
 * The one way into an exporter (suite handoff, section 11: "no exporter can be reached with
 * unredacted text"). `redactFinding` returns a `RedactedFinding`, and every exporter takes only
 * that: the type says so, and `isRedactedFinding` checks it at run time too, since a cast or a
 * copy gets past a type. The finding it returns is frozen, so it can't be changed after it was
 * redacted, and it holds only the model's own fields, so text in an unknown key can't ride along
 * into a JSON export.
 */

import { validateFinding, type Attachment, type Finding, type RedactionRecord } from '../finding.ts'
import { redactTexts, summarizeRedactions, type RedactOptions, type RedactionMatch } from '../redaction/redact.ts'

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
 * numbering: a value reads the same everywhere in the report. Timestamps, severity and image
 * data are left as they are (text redaction can't see into a screenshot). The new counts are
 * added to the redactions the finding already records.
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
  const add: Add = (path, text, set, offset = 0) => fields.push({ path, text, set, offset })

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
  )
  const matches: FieldMatch[] = []
  results.forEach((result, i) => {
    fields[i].set(result.text)
    const { path, offset } = fields[i]
    for (const m of result.matches) matches.push({ field: path, ...m, start: m.start + offset, end: m.end + offset })
  })
  finding.redactions = addCounts(finding.redactions, summarizeRedactions(matches))

  const out = deepFreeze(finding) as RedactedFinding
  issued.add(out)
  return { finding: out, matches }
}

/** A text field: its path, its text, how to write the redacted text back, and where it starts. */
interface Field {
  path: string
  text: string
  set: (text: string) => void
  /** How far into the field `text` starts: matches are given from the field's start. */
  offset: number
}
type Add = (path: string, text: string, set: (text: string) => void, offset?: number) => void

function addAttachment(attachment: Attachment, path: string, add: Add): void {
  add(`${path}.name`, attachment.name, (t) => (attachment.name = t))
  switch (attachment.kind) {
    case 'log':
    case 'har':
      add(`${path}.text`, attachment.text, (t) => (attachment.text = t))
      return
    case 'trace-link': {
      // Everything after the scheme, which validateFinding has checked is http(s): the host can
      // be a secret (an IP address), and a redacted one still reads back, but a scheme can't be.
      const scheme = /^https?:\/\//i.exec(attachment.url)?.[0] ?? ''
      add(`${path}.url`, attachment.url.slice(scheme.length), (t) => (attachment.url = scheme + t), scheme.length)
      return
    }
    case 'screenshot':
    case 'annotated-image':
      // Parameters (`;name=…`) are text no rule reads; keep only the type and the encoding.
      attachment.dataUrl = attachment.dataUrl.replace(
        /^(data:image\/[a-z0-9.+-]+)(;[^,]*)?,/i,
        (_, type: string, params = '') => `${type}${/;base64$/i.test(params) ? ';base64' : ''},`,
      )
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
