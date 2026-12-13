import { FINDING_SCHEMA_VERSION, validateFinding } from '@qa-evidence-toolkit/core'
import { describe, expect, it } from 'vitest'
import type { LoadedImage } from './image'
import { buildFindingStub, toScreenshotAttachment } from './finding'
import { exportFileName } from './canvasExport'
import { computeLayout, type NormalizationMode } from './layout'

const MODES: NormalizationMode[] = ['match-height', 'match-width', 'fit', 'stretch']

const image: LoadedImage = {
  name: 'expected.png',
  dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
  width: 1440,
  height: 900,
}

describe('toScreenshotAttachment', () => {
  it('maps a loaded slot image to a core screenshot attachment', () => {
    expect(toScreenshotAttachment(image)).toEqual({
      kind: 'screenshot',
      name: 'expected.png',
      dataUrl: image.dataUrl,
      width: 1440,
      height: 900,
    })
  })

  it('produces an attachment that validates inside a core Finding', () => {
    const finding = {
      schemaVersion: FINDING_SCHEMA_VERSION,
      id: 'f-1',
      title: 'Header overlaps the hero image',
      summary: '',
      createdAt: '2026-11-29T10:00:00Z',
      updatedAt: '2026-11-29T10:00:00Z',
      environment: {},
      steps: [],
      expected: '',
      actual: '',
      notes: '',
      attachments: [toScreenshotAttachment(image)],
      redactions: [],
    }

    expect(validateFinding(finding)).toEqual({ ok: true, finding })
  })
})

describe('buildFindingStub', () => {
  const actual: LoadedImage = { name: 'actual.png', dataUrl: 'data:image/png;base64,QUJD', width: 1170, height: 2532 }
  const annotated = { dataUrl: 'data:image/png;base64,REVG', width: 2048, height: 1310 }
  const now = new Date('2026-12-08T14:30:05.123Z')

  const stub = () =>
    buildFindingStub({
      id: 'finding-1',
      now,
      images: [
        { image, label: 'Expected' },
        { image: actual, label: 'Build 1.3' },
      ],
      annotated,
    })

  it('builds a whole finding of the current version from the comparison, with blanks for Report to fill', () => {
    expect(stub()).toEqual({
      schemaVersion: FINDING_SCHEMA_VERSION,
      id: 'finding-1',
      title: 'Expected vs Build 1.3',
      summary: '',
      createdAt: '2026-12-08T14:30:05.123Z',
      updatedAt: '2026-12-08T14:30:05.123Z',
      environment: {},
      steps: [],
      expected: '',
      actual: '',
      notes: '',
      attachments: [
        toScreenshotAttachment(image),
        toScreenshotAttachment(actual),
        {
          kind: 'annotated-image',
          name: exportFileName(now),
          dataUrl: annotated.dataUrl,
          width: 2048,
          height: 1310,
        },
      ],
      redactions: [],
    })
  })

  it('trims the labels it names the finding after', () => {
    const finding = buildFindingStub({
      id: 'finding-1',
      now,
      images: [
        { image, label: '  Figma ' },
        { image: actual, label: 'iOS' },
      ],
      annotated,
    })

    expect(finding.title).toBe('Figma vs iOS')
  })

  it.each(MODES)('validates against the core model when the images are laid out with %s', (mode) => {
    // A phone capture beside a desktop one: every mode gives a different canvas.
    const layout = computeLayout([actual, image], mode, { labels: ['Expected', 'Actual'] })

    const finding = buildFindingStub({
      id: 'finding-1',
      now,
      images: [
        { image: actual, label: 'Expected' },
        { image, label: 'Actual' },
      ],
      annotated: { dataUrl: annotated.dataUrl, ...layout.canvas },
    })

    expect(validateFinding(finding)).toEqual({ ok: true, finding })
  })
})
