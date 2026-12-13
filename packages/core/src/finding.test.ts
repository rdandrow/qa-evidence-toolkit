import { describe, expect, it } from 'vitest'
import { FINDING_SCHEMA_VERSION, SEVERITIES, validateFinding, type Finding } from './index'

const PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgo='

function validFinding(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const finding: Finding = {
    schemaVersion: FINDING_SCHEMA_VERSION,
    id: 'f-1',
    title: 'Checkout button is misaligned',
    summary: 'The Checkout button sits below the order total on narrow windows.',
    createdAt: '2026-11-29T10:00:00.000Z',
    updatedAt: '2026-11-29T10:05:00Z',
    environment: { os: 'macOS 26', browser: 'Chrome 140', build: '1.3.0' },
    steps: ['Open the cart', 'Click Checkout'],
    expected: 'Button aligned with the total',
    actual: 'Button is 12px lower',
    notes: '',
    attachments: [
      { kind: 'screenshot', name: 'expected.png', dataUrl: PNG_DATA_URL, width: 800, height: 600 },
      { kind: 'log', name: 'console.log', text: 'TypeError: x is undefined' },
      { kind: 'trace-link', name: 'CI trace', url: 'https://ci.example.com/trace/1' },
    ],
    redactions: [{ ruleId: 'email', count: 2 }],
  }
  return { ...finding, ...overrides }
}

function errorPaths(input: unknown): string[] {
  const result = validateFinding(input)
  return result.ok ? [] : result.errors.map((error) => error.path)
}

describe('validateFinding', () => {
  it('accepts a complete, well-formed finding and returns it typed', () => {
    const input = validFinding({ severity: 'major' })

    const result = validateFinding(input)

    expect(result).toEqual({ ok: true, finding: input })
  })

  it('accepts a minimal finding: empty lists, empty text fields, no severity', () => {
    const input = validFinding({ environment: {}, steps: [], attachments: [], redactions: [], expected: '', actual: '' })

    expect(validateFinding(input).ok).toBe(true)
  })

  it('round-trips through JSON unchanged (plain serializable data)', () => {
    const input = validFinding({ severity: 'minor' })

    const result = validateFinding(JSON.parse(JSON.stringify(input)))

    expect(result).toEqual({ ok: true, finding: input })
  })

  it.each([null, undefined, 'finding', 42, []])('rejects a non-object input: %j', (input) => {
    expect(errorPaths(input)).toEqual([''])
  })

  describe('schema version', () => {
    it('is version 2', () => {
      expect(FINDING_SCHEMA_VERSION).toBe(2)
    })

    it('rejects a missing schemaVersion', () => {
      expect(errorPaths(validFinding({ schemaVersion: undefined }))).toEqual(['schemaVersion'])
    })

    it.each([FINDING_SCHEMA_VERSION + 1, 0, 1.5])('rejects version %s with a message naming what this build reads', (version) => {
      const result = validateFinding(validFinding({ schemaVersion: version }))

      expect(result.ok).toBe(false)
      if (result.ok) return
      expect(result.errors).toEqual([
        {
          path: 'schemaVersion',
          message: `unsupported schema version ${version} (this build reads 1 to ${FINDING_SCHEMA_VERSION})`,
        },
      ])
    })
  })

  describe('migration from version 1', () => {
    function versionOne(overrides: Record<string, unknown> = {}): Record<string, unknown> {
      const { summary: _summary, ...rest } = validFinding()
      return { ...rest, schemaVersion: 1, ...overrides }
    }

    it('reads a version 1 finding as version 2 with an empty summary', () => {
      const result = validateFinding(versionOne())

      expect(result).toEqual({ ok: true, finding: { ...validFinding(), schemaVersion: 2, summary: '' } })
    })

    it('reads a version 1 finding saved as JSON', () => {
      const result = validateFinding(JSON.parse(JSON.stringify(versionOne({ severity: 'minor' }))))

      expect(result).toEqual({ ok: true, finding: { ...validFinding({ severity: 'minor' }), summary: '' } })
    })

    it('drops a summary key on a version 1 finding, which version 1 never had', () => {
      const result = validateFinding(versionOne({ summary: 'from somewhere else' }))

      expect(result.ok && result.finding.summary).toBe('')
    })

    it('leaves the version 1 input untouched', () => {
      const input = versionOne()
      const before: unknown = JSON.parse(JSON.stringify(input))

      validateFinding(input)

      expect(input).toEqual(before)
    })

    it('reports a version 1 finding\'s problems at their own paths', () => {
      expect(errorPaths(versionOne({ title: '', steps: [1] }))).toEqual(['title', 'steps[0]'])
    })
  })

  describe('required text fields', () => {
    it.each(['id', 'title'])('rejects a missing, non-string, or blank %s', (field) => {
      expect(errorPaths(validFinding({ [field]: undefined }))).toEqual([field])
      expect(errorPaths(validFinding({ [field]: 7 }))).toEqual([field])
      expect(errorPaths(validFinding({ [field]: '   ' }))).toEqual([field])
    })

    it.each(['summary', 'expected', 'actual', 'notes'])('requires %s to be a string (empty is allowed)', (field) => {
      expect(errorPaths(validFinding({ [field]: undefined }))).toEqual([field])
      expect(errorPaths(validFinding({ [field]: ['not', 'a', 'string'] }))).toEqual([field])
    })
  })

  describe('timestamps', () => {
    it.each(['createdAt', 'updatedAt'])('requires %s to be an ISO 8601 date-time', (field) => {
      expect(errorPaths(validFinding({ [field]: '2026-11-29T10:00:00+02:00' }))).toEqual([])
      expect(errorPaths(validFinding({ [field]: undefined }))).toEqual([field])
      expect(errorPaths(validFinding({ [field]: '2026-11-29' }))).toEqual([field])
      expect(errorPaths(validFinding({ [field]: 'yesterday' }))).toEqual([field])
      expect(errorPaths(validFinding({ [field]: '2026-13-45T99:00:00Z' }))).toEqual([field])
      // V8's Date.parse rolls these over (Feb 31 -> Mar 3) instead of rejecting them.
      expect(errorPaths(validFinding({ [field]: '2026-02-31T10:00:00Z' }))).toEqual([field])
      expect(errorPaths(validFinding({ [field]: '2026-11-29T24:00:00Z' }))).toEqual([field])
      expect(errorPaths(validFinding({ [field]: '2026-11-29T10:60:00Z' }))).toEqual([field])
      expect(errorPaths(validFinding({ [field]: '2026-11-29T10:00:00+24:00' }))).toEqual([field])
      expect(errorPaths(validFinding({ [field]: '2028-02-29T10:00:00Z' }))).toEqual([])
      expect(errorPaths(validFinding({ [field]: '2026-02-29T10:00:00Z' }))).toEqual([field])
      expect(errorPaths(validFinding({ [field]: 1764410400000 }))).toEqual([field])
    })
  })

  describe('environment', () => {
    it('requires an object', () => {
      expect(errorPaths(validFinding({ environment: undefined }))).toEqual(['environment'])
      expect(errorPaths(validFinding({ environment: ['macOS'] }))).toEqual(['environment'])
    })

    it('requires every known field that is present to be a string', () => {
      expect(errorPaths(validFinding({ environment: { os: 26, url: 'https://example.com' } }))).toEqual([
        'environment.os',
      ])
    })
  })

  describe('steps', () => {
    it('requires an array of strings and points at the bad entry', () => {
      expect(errorPaths(validFinding({ steps: 'Open the cart' }))).toEqual(['steps'])
      expect(errorPaths(validFinding({ steps: ['Open the cart', 3] }))).toEqual(['steps[1]'])
    })
  })

  describe('severity', () => {
    it.each(SEVERITIES)('accepts %s', (severity) => {
      expect(errorPaths(validFinding({ severity }))).toEqual([])
    })

    it('rejects a value outside the allowed set', () => {
      expect(errorPaths(validFinding({ severity: 'urgent' }))).toEqual(['severity'])
    })
  })

  describe('attachments', () => {
    it('requires an array', () => {
      expect(errorPaths(validFinding({ attachments: {} }))).toEqual(['attachments'])
    })

    it.each(['screenshot', 'annotated-image'])('validates a %s image attachment', (kind) => {
      const image = { kind, name: 'a.png', dataUrl: PNG_DATA_URL, width: 10, height: 20 }

      expect(errorPaths(validFinding({ attachments: [image] }))).toEqual([])
      expect(errorPaths(validFinding({ attachments: [{ ...image, dataUrl: 'https://example.com/a.png' }] }))).toEqual([
        'attachments[0].dataUrl',
      ])
      for (const dataUrl of ['data:image/png;', 'data:image/png;base64', 'data:image/png;base64,']) {
        expect(errorPaths(validFinding({ attachments: [{ ...image, dataUrl }] }))).toEqual(['attachments[0].dataUrl'])
      }
      expect(errorPaths(validFinding({ attachments: [{ ...image, width: 0, height: 1.5 }] }))).toEqual([
        'attachments[0].width',
        'attachments[0].height',
      ])
    })

    it.each(['log', 'har'])('validates a %s text attachment', (kind) => {
      expect(errorPaths(validFinding({ attachments: [{ kind, name: 'x', text: '' }] }))).toEqual([])
      expect(errorPaths(validFinding({ attachments: [{ kind, name: 'x' }] }))).toEqual(['attachments[0].text'])
    })

    it('validates a trace-link attachment as an http(s) URL', () => {
      const link = { kind: 'trace-link', name: 'trace' }

      expect(errorPaths(validFinding({ attachments: [{ ...link, url: 'http://localhost:9323/trace' }] }))).toEqual([])
      expect(errorPaths(validFinding({ attachments: [{ ...link, url: 'javascript:alert(1)' }] }))).toEqual([
        'attachments[0].url',
      ])
      expect(errorPaths(validFinding({ attachments: [{ ...link, url: 'not a url' }] }))).toEqual([
        'attachments[0].url',
      ])
      for (const url of ['http://:', 'https://-', 'https://.', 'https://user:token@ci.example.com/trace']) {
        expect(errorPaths(validFinding({ attachments: [{ ...link, url }] })), url).toEqual(['attachments[0].url'])
      }
      for (const url of ['https://ci.example.com:8443/runs/1?attempt=2#t=3', 'http://127.0.0.1:9323']) {
        expect(errorPaths(validFinding({ attachments: [{ ...link, url }] })), url).toEqual([])
      }
    })

    it('accepts a trace link that redaction changed, so an exported finding reads back', () => {
      const link = { kind: 'trace-link', name: 'trace' }

      for (const url of [
        'http://[REDACTED:ipv4-1]:8080/trace',
        'https://ci.[REDACTED:custom-1].test/t',
        'http://host.test:[REDACTED:custom-1]/trace',
        '[REDACTED:custom-1]/trace',
        '[REDACTED:custom-1]://ci.example.test/trace',
        // `deny` can cut into the scheme or the slashes: what's left is still no other scheme.
        'https:[REDACTED:custom-1]/trace',
        'h[REDACTED:custom-1]s://ci.example.test/trace',
        'https[REDACTED:custom-1]//ci.example.test/trace',
      ]) {
        expect(errorPaths(validFinding({ attachments: [{ ...link, url }] })), url).toEqual([])
      }
      for (const url of ['https://[nope]/t', 'javascript:[REDACTED:ipv4-1]', 'https://a b/[REDACTED:custom-1]', 'data:x[REDACTED:custom-1]', '\u0001javascript:[REDACTED:custom-1]', 'x']) {
        expect(errorPaths(validFinding({ attachments: [{ ...link, url }] })), url).toEqual(['attachments[0].url'])
      }
    })

    it('requires every attachment to have a non-blank name', () => {
      expect(errorPaths(validFinding({ attachments: [{ kind: 'log', name: '', text: 'x' }] }))).toEqual([
        'attachments[0].name',
      ])
    })

    it('rejects an unknown kind or a non-object entry', () => {
      expect(errorPaths(validFinding({ attachments: [{ kind: 'video', name: 'v.mp4' }, 'x'] }))).toEqual([
        'attachments[0].kind',
        'attachments[1]',
      ])
    })
  })

  describe('redactions', () => {
    it('requires a ruleId in the rule id format, so it is safe to print in a report', () => {
      for (const ruleId of ['email', 'url-token', 'custom']) {
        expect(errorPaths(validFinding({ redactions: [{ ruleId, count: 1 }] })), ruleId).toEqual([])
      }
      for (const ruleId of ['alice@example.test\n## Injected', 'Email', 'a--b', '-a', 'a'.repeat(65)]) {
        expect(errorPaths(validFinding({ redactions: [{ ruleId, count: 1 }] })), ruleId).toEqual(['redactions[0].ruleId'])
      }
    })

    it('requires entries with a ruleId and a positive integer count', () => {
      expect(errorPaths(validFinding({ redactions: undefined }))).toEqual(['redactions'])
      expect(errorPaths(validFinding({ redactions: [{ ruleId: '', count: 0 }, 'email'] }))).toEqual([
        'redactions[0].ruleId',
        'redactions[0].count',
        'redactions[1]',
      ])
    })
  })

  it('rejects objects that are not plain JSON objects (Map, Date, class instances)', () => {
    expect(errorPaths(validFinding({ environment: new Map([['os', 'macOS']]) }))).toEqual(['environment'])
    expect(errorPaths(validFinding({ environment: new Date() }))).toEqual(['environment'])
    expect(errorPaths(new (class Finding {})()) ).toEqual([''])
  })

  it('returns a copy with only known fields, leaving the input untouched', () => {
    const input = validFinding({
      junk: true,
      environment: { os: 'macOS', device: 42 },
      attachments: [{ kind: 'log', name: 'x', text: 'y', extra: { nested: 1 } }],
      redactions: [{ ruleId: 'email', count: 1, note: 'n' }],
    })

    const result = validateFinding(input)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.finding).not.toBe(input)
    expect(result.finding).not.toHaveProperty('junk')
    expect(result.finding.environment).toEqual({ os: 'macOS' })
    expect(result.finding.attachments).toEqual([{ kind: 'log', name: 'x', text: 'y' }])
    expect(result.finding.redactions).toEqual([{ ruleId: 'email', count: 1 }])
    result.finding.steps.push('mutated')
    expect(input.steps).toEqual(['Open the cart', 'Click Checkout'])
  })

  it('reports every problem at once, not just the first', () => {
    const input = validFinding({ title: '', steps: null, severity: 'urgent' })

    expect(errorPaths(input)).toEqual(['title', 'steps', 'severity'])
  })
})
