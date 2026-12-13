import { FINDING_SCHEMA_VERSION, type Finding, type ImageAttachment } from '@qa-evidence-toolkit/core'
import { exportFileName } from './canvasExport'
import type { LoadedImage } from './image'

/** A slot's screenshot as a core attachment: the building block of Compare's finding stub. */
export function toScreenshotAttachment(image: LoadedImage): ImageAttachment {
  return {
    kind: 'screenshot',
    name: image.name,
    dataUrl: image.dataUrl,
    width: image.width,
    height: image.height,
  }
}

export interface FindingStubInput {
  id: string
  /** When the stub is made: its created and updated time, and the annotated image's file name. */
  now: Date
  /** Each compared image in order, with the label it's shown under (never blank). */
  images: { image: LoadedImage; label: string }[]
  /** The exported comparison: a PNG data URL at the layout's canvas size. */
  annotated: { dataUrl: string; width: number; height: number }
}

/**
 * The finding Compare hands to Report (suite handoff, step 7(c)): titled after the labels,
 * with each screenshot and the annotated comparison attached. Everything a person writes
 * (summary, steps, expected, actual, notes, environment) is left blank for Report to fill in.
 */
export function buildFindingStub({ id, now, images, annotated }: FindingStubInput): Finding {
  const time = now.toISOString()
  return {
    schemaVersion: FINDING_SCHEMA_VERSION,
    id,
    title: images.map(({ label }) => label.trim()).join(' vs '),
    summary: '',
    createdAt: time,
    updatedAt: time,
    environment: {},
    steps: [],
    expected: '',
    actual: '',
    notes: '',
    attachments: [
      ...images.map(({ image }) => toScreenshotAttachment(image)),
      { kind: 'annotated-image', name: exportFileName(now), ...annotated },
    ],
    redactions: [],
  }
}
