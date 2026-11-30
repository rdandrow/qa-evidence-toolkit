/**
 * The evidence model shared by Compare, Report, and Triage (suite handoff, section 8).
 *
 * A Finding is plain, JSON-serializable data. `schemaVersion` lets saved files be migrated
 * when the shape changes: bump FINDING_SCHEMA_VERSION and add a migration rather than
 * changing what version 1 means.
 */

export const FINDING_SCHEMA_VERSION = 1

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

const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/
const IMAGE_DATA_URL = /^data:image\/[a-z0-9.+-]+[;,]/i
// Scheme, then a host with no whitespace. Core stays free of DOM/Node globals such as `URL`.
const HTTP_URL = /^https?:\/\/[^\s/?#]+([/?#]\S*)?$/i

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonBlankString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

function isIsoDateTime(value: unknown): boolean {
  return typeof value === 'string' && ISO_DATE_TIME.test(value) && !Number.isNaN(Date.parse(value))
}

function isPositiveInteger(value: unknown): boolean {
  return Number.isInteger(value) && (value as number) > 0
}

function isHttpUrl(value: unknown): boolean {
  return typeof value === 'string' && HTTP_URL.test(value)
}

function validateAttachment(value: unknown, path: string, errors: ValidationError[]): void {
  if (!isObject(value)) {
    errors.push({ path, message: 'must be an object' })
    return
  }
  const fail = (field: string, message: string) => errors.push({ path: `${path}.${field}`, message })

  switch (value.kind) {
    case 'screenshot':
    case 'annotated-image':
      if (!isNonBlankString(value.name)) fail('name', 'must be a non-empty string')
      if (typeof value.dataUrl !== 'string' || !IMAGE_DATA_URL.test(value.dataUrl)) {
        fail('dataUrl', 'must be a data:image/... URL')
      }
      if (!isPositiveInteger(value.width)) fail('width', 'must be a positive integer')
      if (!isPositiveInteger(value.height)) fail('height', 'must be a positive integer')
      return
    case 'log':
    case 'har':
      if (!isNonBlankString(value.name)) fail('name', 'must be a non-empty string')
      if (typeof value.text !== 'string') fail('text', 'must be a string')
      return
    case 'trace-link':
      if (!isNonBlankString(value.name)) fail('name', 'must be a non-empty string')
      if (!isHttpUrl(value.url)) fail('url', 'must be an http(s) URL')
      return
    default:
      fail('kind', 'must be one of screenshot, annotated-image, log, har, trace-link')
  }
}

/**
 * Checks that untrusted input (a saved file, another module's output) is a valid Finding.
 * Reports every problem it finds, each with a path, so a UI can show them all at once.
 */
export function validateFinding(input: unknown): ValidationResult {
  if (!isObject(input)) {
    return { ok: false, errors: [{ path: '', message: 'must be an object' }] }
  }
  const errors: ValidationError[] = []
  const fail = (path: string, message: string) => errors.push({ path, message })

  if (input.schemaVersion !== FINDING_SCHEMA_VERSION) {
    fail(
      'schemaVersion',
      typeof input.schemaVersion === 'number'
        ? `unsupported schema version ${input.schemaVersion} (this build reads ${FINDING_SCHEMA_VERSION})`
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

  for (const field of ['expected', 'actual'] as const) {
    if (typeof input[field] !== 'string') fail(field, 'must be a string')
  }

  if (input.severity !== undefined && !SEVERITIES.includes(input.severity as Severity)) {
    fail('severity', `must be one of ${SEVERITIES.join(', ')}`)
  }

  if (typeof input.notes !== 'string') fail('notes', 'must be a string')

  if (!Array.isArray(input.attachments)) {
    fail('attachments', 'must be an array')
  } else {
    input.attachments.forEach((attachment, i) => validateAttachment(attachment, `attachments[${i}]`, errors))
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
      if (!isNonBlankString(record.ruleId)) fail(`${path}.ruleId`, 'must be a non-empty string')
      if (!isPositiveInteger(record.count)) fail(`${path}.count`, 'must be a positive integer')
    })
  }

  return errors.length === 0 ? { ok: true, finding: input as unknown as Finding } : { ok: false, errors }
}
