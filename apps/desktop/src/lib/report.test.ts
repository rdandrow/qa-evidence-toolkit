import { FINDING_SCHEMA_VERSION, validateFinding, type Finding } from '@qa-evidence-toolkit/core'
import { describe, expect, it } from 'vitest'
import { blankReport, fillEnvironment, previewSegments, reportPreview, withComparison } from './report'

const now = new Date('2026-12-13T10:42:00.000Z')

const screenshot = (name: string) =>
  ({ kind: 'screenshot', name, dataUrl: 'data:image/png;base64,QUJD', width: 10, height: 20 }) as const

function stub(overrides: Partial<Finding> = {}): Finding {
  return {
    ...blankReport('stub-1', now),
    title: 'Expected vs Actual',
    attachments: [
      screenshot('expected.png'),
      screenshot('actual.png'),
      { kind: 'annotated-image', name: 'comparison.png', dataUrl: 'data:image/png;base64,REVG', width: 20, height: 20 },
    ],
    ...overrides,
  }
}

describe('blankReport', () => {
  it('is a valid finding with nothing written in it yet', () => {
    const report = blankReport('report-1', now)

    expect(report).toEqual({
      schemaVersion: FINDING_SCHEMA_VERSION,
      id: 'report-1',
      title: '',
      summary: '',
      createdAt: '2026-12-13T10:42:00.000Z',
      updatedAt: '2026-12-13T10:42:00.000Z',
      environment: {},
      steps: [],
      expected: '',
      actual: '',
      notes: '',
      attachments: [],
      redactions: [],
    })
  })
})

describe('withComparison', () => {
  it('replaces the images that came from Compare and keeps everything written', () => {
    const draft: Finding = {
      ...stub(),
      title: 'Save button moves',
      summary: 'It jumps right',
      steps: ['Open settings'],
      attachments: [
        screenshot('old.png'),
        { kind: 'log', name: 'console.log', text: 'boom' },
        { kind: 'annotated-image', name: 'old-comparison.png', dataUrl: 'data:image/png;base64,T0xE', width: 5, height: 5 },
      ],
    }

    const next = withComparison(draft, stub())

    expect(next.title).toBe('Save button moves')
    expect(next.summary).toBe('It jumps right')
    expect(next.steps).toEqual(['Open settings'])
    expect(next.id).toBe(draft.id)
    expect(next.attachments.map((a) => a.name)).toEqual(['expected.png', 'actual.png', 'comparison.png', 'console.log'])
  })

  it("takes the comparison's title while the report has none", () => {
    expect(withComparison({ ...stub(), title: '  ' }, stub({ title: 'Figma vs iOS' })).title).toBe('Figma vs iOS')
  })
})

describe('fillEnvironment', () => {
  it('fills only the fields that are empty', () => {
    expect(fillEnvironment({ os: 'macOS 15', browser: ' ' }, { os: 'macOS 26.1', browser: 'Chrome 145' })).toEqual({
      os: 'macOS 15',
      browser: 'Chrome 145',
    })
  })

  it('returns the same object when nothing is filled', () => {
    const environment = { os: 'macOS 15' }

    expect(fillEnvironment(environment, { os: 'macOS 26.1' })).toBe(environment)
    expect(fillEnvironment(environment, {})).toBe(environment)
  })
})

describe('reportPreview', () => {
  it('is the redacted Markdown, with the number of matches', () => {
    const preview = reportPreview({ ...stub(), title: 'Login fails for qa@example.com', actual: 'Mail qa@example.com' })

    expect(preview.markdown).toMatch(/^# Login fails for \[REDACTED:email-1\]\n/)
    expect(preview.markdown).toContain('Mail [REDACTED:email-1]')
    expect(preview.markdown).not.toContain('qa@example.com')
    expect(preview.matches).toBe(2)
  })

  it('names a report with no title, which the model requires, as untitled', () => {
    const preview = reportPreview(blankReport('report-1', now))

    expect(preview.markdown).toMatch(/^# Untitled report\n/)
    expect(validateFinding(blankReport('report-1', now)).ok).toBe(false)
  })

  it('keeps what the person chose to keep, and lists every value for the review', () => {
    const draft = { ...stub(), title: 'Login fails for qa@example.com', actual: 'Server 10.0.0.12 answered' }
    const preview = reportPreview(draft, { kept: ['qa@example.com'], list: { values: [], domains: [] } })

    expect(preview.markdown).toMatch(/^# Login fails for qa@example\.com\n/)
    expect(preview.markdown).toContain('Server [REDACTED:ipv4-1] answered')
    expect(preview.matches).toBe(1)
    expect(preview.items.map((item) => [item.value, item.state])).toEqual([
      ['qa@example.com', 'kept'],
      ['10.0.0.12', 'redacted'],
    ])
  })

  it('gives the files to write beside the Markdown, redacted as it is', () => {
    const draft = { ...stub(), attachments: [{ kind: 'log' as const, name: 'console.log', text: 'token for qa@example.com' }] }
    expect(reportPreview(draft).files).toEqual([
      { kind: 'text', name: 'console.log', mediaType: 'text/plain', text: 'token for [REDACTED:email-1]' },
    ])
  })
})

describe('previewSegments', () => {
  const written = ['[REDACTED:email-1]', '[REDACTED:ip-2]']

  it('marks each placeholder the redaction wrote, so the preview can highlight it', () => {
    expect(previewSegments('Mail [REDACTED:email-1] or [REDACTED:ip-2].', written)).toEqual([
      { text: 'Mail ', redacted: false },
      { text: '[REDACTED:email-1]', redacted: true },
      { text: ' or ', redacted: false },
      { text: '[REDACTED:ip-2]', redacted: true },
      { text: '.', redacted: false },
    ])
  })

  it('marks a placeholder that link text escaped, both brackets and nothing more', () => {
    expect(previewSegments('[trace for \\[REDACTED:email-1\\]](x)', written)).toEqual([
      { text: '[trace for ', redacted: false },
      { text: '\\[REDACTED:email-1\\]', redacted: true },
      { text: '](x)', redacted: false },
    ])
  })

  it("leaves a backslash the person wrote outside the mark", () => {
    expect(previewSegments('C:\\[REDACTED:email-1]', written)).toEqual([
      { text: 'C:\\', redacted: false },
      { text: '[REDACTED:email-1]', redacted: true },
    ])
  })

  it('leaves text shaped like a placeholder alone when the redaction did not write it', () => {
    expect(previewSegments('seen with [REDACTED:email-7]', written)).toEqual([
      { text: 'seen with [REDACTED:email-7]', redacted: false },
    ])
  })

  it('is one plain segment when nothing was redacted', () => {
    expect(previewSegments('# Title\n', [])).toEqual([{ text: '# Title\n', redacted: false }])
  })
})

describe('reportPreview placeholders', () => {
  it('lists the placeholders the redaction wrote, and not one the person pasted', () => {
    const preview = reportPreview({ ...blankReport('r', now), title: 'Mail qa@example.com', notes: 'seen with [REDACTED:email-1]' })

    expect(preview.placeholders).toEqual(['[REDACTED:email-2]'])
    expect(preview.markdown).toContain('seen with [REDACTED:email-1]')
  })
})
