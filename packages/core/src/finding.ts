/**
 * The evidence model shared by Compare, Report, and Triage (suite handoff, section 8).
 *
 * A Finding is plain, JSON-serializable data. `schemaVersion` lets saved files be migrated
 * when the shape changes: bump FINDING_SCHEMA_VERSION and add a migration to MIGRATIONS
 * rather than changing what an earlier version means.
 *
 * Version 2 (Report, step 11) added `summary`.
 */

export const FINDING_SCHEMA_VERSION = 2

export const SEVERITIES = ['critical', 'major', 'minor', 'trivial'] as const
export type Severity = (typeof SEVERITIES)[number]

export const ENVIRONMENT_FIELDS = ['os', 'browser', 'appVersion', 'build', 'url'] as const
export type Environment = Partial<Record<(typeof ENVIRONMENT_FIELDS)[number], string>>

export interface ImageAttachment {
  kind: 'screenshot' | 'annotated-image'
  name: string
  /** A `data:image/...` URL, so the finding stays self-contained and serializable. */
  dataUrl: string
  width: number
  height: number
}

export interface TextAttachment {
  kind: 'log' | 'har'
  name: string
  text: string
}

export interface LinkAttachment {
  kind: 'trace-link'
  name: string
  /** An http(s) URL. */
  url: string
}

export type Attachment = ImageAttachment | TextAttachment | LinkAttachment

/** What the redaction step removed: which rule fired, and how many times. */
export interface RedactionRecord {
  ruleId: string
  count: number
}

export interface Finding {
  schemaVersion: typeof FINDING_SCHEMA_VERSION
  id: string
  title: string
  /** A short description for the report; may be empty (Report then falls back to the title). */
  summary: string
  /** ISO 8601 date-time, e.g. `2026-11-29T10:00:00.000Z`. */
  createdAt: string
  /** ISO 8601 date-time. */
  updatedAt: string
  environment: Environment
  steps: string[]
  expected: string
  actual: string
  severity?: Severity
  notes: string
  attachments: Attachment[]
  redactions: RedactionRecord[]
}

export interface ValidationError {
  /** Where the problem is, e.g. `attachments[0].url`; empty for the input as a whole. */
  path: string
  message: string
}

export type ValidationResult = { ok: true; finding: Finding } | { ok: false; errors: ValidationError[] }

type Json = Record<string, unknown>
type Fail = (path: string, message: string) => void

const ISO_DATE_TIME =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-](\d{2}):(\d{2}))$/
// `data:image/<subtype>[;params],<payload>` with a non-empty payload.
const IMAGE_DATA_URL = /^data:image\/[a-z0-9.+-]+(?:;[^,]*)?,.+$/i
// http(s), then a hostname or IPv4 (dot-separated labels, so no userinfo), an optional port,
// and an optional path/query/fragment. Core stays free of DOM/Node globals such as `URL`.
const HTTP_URL =
  /^https?:\/\/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*(?::\d{1,5})?(?:[/?#]\S*)?$/i
// A link `redactFinding` changed: anywhere (host, port, even the scheme or its slashes, under
// `deny`), so the http(s) shape can't be required of it. It must hold a placeholder and no
// whitespace, and start with `http:` or `https:` or with no scheme at all (what's left of a
// scheme a placeholder cut into isn't one), so it's still never a `javascript:` or other link.
// A browser skips control characters before a scheme, so they don't hide one here either.
const REDACTED_URL =
  /^(?:https?:|(?!\p{Cc}*[a-z][a-z0-9+.-]*:))(?=\S*\[REDACTED:[a-z0-9-]{1,64}-\d{1,9}\])\S*$/iu
// What the redaction engine names its rules (and `custom`): safe to print in a report as it is.
const RULE_ID = /^(?=.{1,64}$)[a-z0-9]+(?:-[a-z0-9]+)*$/

const ATTACHMENT_KINDS: readonly Attachment['kind'][] = ['screenshot', 'annotated-image', 'log', 'har', 'trace-link']

/** A plain JSON object: not an array, Map, Date, or class instance. */
function isObject(value: unknown): value is Json {
  if (typeof value !== 'object' || value === null) return false
  const proto: unknown = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function isNonBlankString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

function daysInMonth(year: number, month: number): number {
  // Day 0 of the next month is the last day of this one; UTC avoids local-time shifts.
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** ISO 8601 date-time with every component in range (no Feb 31, no 24:00, no +24:00). */
function isIsoDateTime(value: unknown): boolean {
  if (typeof value !== 'string') return false
  const match = ISO_DATE_TIME.exec(value)
  if (!match) return false
  const [year, month, day, hour, minute, second = 0, offsetHours = 0, offsetMinutes = 0] = match
    .slice(1)
    .map((part) => (part === undefined ? undefined : Number(part))) as number[]
  return (
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= daysInMonth(year, month) &&
    hour <= 23 &&
    minute <= 59 &&
    second <= 59 &&
    offsetHours <= 23 &&
    offsetMinutes <= 59
  )
}

function isPositiveInteger(value: unknown): boolean {
  return Number.isInteger(value) && (value as number) > 0
}

function validateAttachment(value: unknown, path: string, fail: Fail): void {
  if (!isObject(value)) {
    fail(path, 'must be an object')
    return
  }
  if (!ATTACHMENT_KINDS.includes(value.kind as Attachment['kind'])) {
    fail(`${path}.kind`, `must be one of ${ATTACHMENT_KINDS.join(', ')}`)
    return
  }
  if (!isNonBlankString(value.name)) fail(`${path}.name`, 'must be a non-empty string')

  switch (value.kind as Attachment['kind']) {
    case 'screenshot':
    case 'annotated-image':
      if (typeof value.dataUrl !== 'string' || !IMAGE_DATA_URL.test(value.dataUrl)) {
        fail(`${path}.dataUrl`, 'must be a data:image/... URL with a payload')
      }
      if (!isPositiveInteger(value.width)) fail(`${path}.width`, 'must be a positive integer')
      if (!isPositiveInteger(value.height)) fail(`${path}.height`, 'must be a positive integer')
      return
    case 'log':
    case 'har':
      if (typeof value.text !== 'string') fail(`${path}.text`, 'must be a string')
      return
    case 'trace-link':
      if (typeof value.url !== 'string' || !(HTTP_URL.test(value.url) || REDACTED_URL.test(value.url))) {
        fail(`${path}.url`, 'must be an http(s) URL with a valid host and no credentials')
      }
  }
}

/** Copies only the known fields of an already-validated attachment. */
function pickAttachment(attachment: Attachment): Attachment {
  switch (attachment.kind) {
    case 'screenshot':
    case 'annotated-image': {
      const { kind, name, dataUrl, width, height } = attachment
      return { kind, name, dataUrl, width, height }
    }
    case 'log':
    case 'har': {
      const { kind, name, text } = attachment
      return { kind, name, text }
    }
    case 'trace-link': {
      const { kind, name, url } = attachment
      return { kind, name, url }
    }
  }
}

/** Copies only the known fields of an already-validated finding, so unknown keys never leak. */
function pickFinding(input: Finding): Finding {
  const environment: Environment = {}
  for (const field of ENVIRONMENT_FIELDS) {
    if (input.environment[field] !== undefined) environment[field] = input.environment[field]
  }
  return {
    schemaVersion: input.schemaVersion,
    id: input.id,
    title: input.title,
    summary: input.summary,
    createdAt: input.createdAt,
    updatedAt: input.updatedAt,
    environment,
    steps: [...input.steps],
    expected: input.expected,
    actual: input.actual,
    ...(input.severity === undefined ? {} : { severity: input.severity }),
    notes: input.notes,
    attachments: input.attachments.map(pickAttachment),
    redactions: input.redactions.map(({ ruleId, count }) => ({ ruleId, count })),
  }
}

/**
 * Upgrades a finding saved by an earlier version by one version: `MIGRATIONS[n]` turns version
 * `n` into version `n + 1`. Each returns a new object and leaves its input alone. They run before
 * validation, so they can't assume their input is well formed.
 */
const MIGRATIONS: Record<number, (input: Json) => Json> = {
  // Version 1 had no summary: any `summary` key on one was unknown, and dropped.
  1: (input) => ({ ...input, schemaVersion: 2, summary: '' }),
}

function migrate(input: Json): Json {
  let current = input
  while (typeof current.schemaVersion === 'number' && current.schemaVersion in MIGRATIONS) {
    current = MIGRATIONS[current.schemaVersion](current)
  }
  return current
}

/**
 * Checks that untrusted input (a saved file, another module's output) is a valid Finding.
 * Reports every problem it finds, each with a path, so a UI can show them all at once. On
 * success it returns a fresh copy holding only the known fields: unknown keys are dropped,
 * and changing the result never changes the input. A finding saved by an earlier version is
 * upgraded to this one first.
 */
export function validateFinding(raw: unknown): ValidationResult {
  if (!isObject(raw)) {
    return { ok: false, errors: [{ path: '', message: 'must be an object' }] }
  }
  const input = migrate(raw)
  const errors: ValidationError[] = []
  const fail: Fail = (path, message) => errors.push({ path, message })

  if (input.schemaVersion !== FINDING_SCHEMA_VERSION) {
    fail(
      'schemaVersion',
      typeof input.schemaVersion === 'number'
        ? `unsupported schema version ${input.schemaVersion} (this build reads 1 to ${FINDING_SCHEMA_VERSION})`
        : `must be ${FINDING_SCHEMA_VERSION}`,
    )
  }

  for (const field of ['id', 'title'] as const) {
    if (!isNonBlankString(input[field])) fail(field, 'must be a non-empty string')
  }
  for (const field of ['createdAt', 'updatedAt'] as const) {
    if (!isIsoDateTime(input[field])) fail(field, 'must be an ISO 8601 date-time')
  }

  if (!isObject(input.environment)) {
    fail('environment', 'must be an object')
  } else {
    for (const field of ENVIRONMENT_FIELDS) {
      const value = input.environment[field]
      if (value !== undefined && typeof value !== 'string') fail(`environment.${field}`, 'must be a string')
    }
  }

  if (!Array.isArray(input.steps)) {
    fail('steps', 'must be an array of strings')
  } else {
    input.steps.forEach((step, i) => {
      if (typeof step !== 'string') fail(`steps[${i}]`, 'must be a string')
    })
  }

  for (const field of ['summary', 'expected', 'actual'] as const) {
    if (typeof input[field] !== 'string') fail(field, 'must be a string')
  }

  if (input.severity !== undefined && !SEVERITIES.includes(input.severity as Severity)) {
    fail('severity', `must be one of ${SEVERITIES.join(', ')}`)
  }

  if (typeof input.notes !== 'string') fail('notes', 'must be a string')

  if (!Array.isArray(input.attachments)) {
    fail('attachments', 'must be an array')
  } else {
    input.attachments.forEach((attachment, i) => validateAttachment(attachment, `attachments[${i}]`, fail))
  }

  if (!Array.isArray(input.redactions)) {
    fail('redactions', 'must be an array')
  } else {
    input.redactions.forEach((record, i) => {
      const path = `redactions[${i}]`
      if (!isObject(record)) {
        fail(path, 'must be an object')
        return
      }
      if (typeof record.ruleId !== 'string' || !RULE_ID.test(record.ruleId)) {
        fail(`${path}.ruleId`, 'must be a rule id: lowercase letters and digits, joined by single hyphens')
      }
      if (!isPositiveInteger(record.count)) fail(`${path}.count`, 'must be a positive integer')
    })
  }

  return errors.length === 0 ? { ok: true, finding: pickFinding(input as unknown as Finding) } : { ok: false, errors }
}
