import { FINDING_SCHEMA_VERSION, validateFinding } from '@qa-evidence-toolkit/core'
import { describe, expect, it } from 'vitest'
import type { LoadedImage } from './image'
import { toScreenshotAttachment } from './finding'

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
