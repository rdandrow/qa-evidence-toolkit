import { describe, expect, it, vi } from 'vitest'
import { CANVAS_FONT_FAMILY, CANVAS_FONT_WEIGHTS, loadCanvasFont } from './canvasFont'

/** A stand-in font face: one unicode-range subset of one weight, as @fontsource declares them. */
function face(family: string, weight: string, fails = false) {
  return {
    family,
    weight,
    status: 'unloaded' as FontFaceLoadStatus,
    load: vi.fn(async function (this: { status: FontFaceLoadStatus }) {
      if (fails) throw new Error('network')
      this.status = 'loaded'
    }),
  }
}

describe('loadCanvasFont', () => {
  it('is Inter, regular for labels and text and bold for marker numerals', () => {
    expect(CANVAS_FONT_FAMILY).toBe('Inter')
    expect(CANVAS_FONT_WEIGHTS).toEqual([400, 700])
  })

  it('loads every subset of every weight the canvas draws with, not only the Latin one', async () => {
    // A canvas measures text once: a subset that arrives later (Cyrillic, Greek, Polish
    // letters) would leave that text measured and drawn in a fallback font.
    const faces = [
      face('Inter', '400'),
      face('"Inter"', '400'),
      face('Inter', '700'),
      face('Inter', '300'),
      face('Roboto', '400'),
    ]

    await loadCanvasFont(faces as unknown as Iterable<FontFace>)

    expect(faces.map((f) => f.load.mock.calls.length)).toEqual([1, 1, 1, 0, 0])
  })

  it('rejects when a weight has no face, rather than letting Konva draw it in a fallback', async () => {
    const faces = [face('Inter', '400')]

    await expect(loadCanvasFont(faces as unknown as Iterable<FontFace>)).rejects.toThrow(
      'The canvas font (700 Inter) is not bundled',
    )
  })

  it('rejects when a face fails to load', async () => {
    const faces = [face('Inter', '400'), face('Inter', '700', true)]

    await expect(loadCanvasFont(faces as unknown as Iterable<FontFace>)).rejects.toThrow('network')
  })
})
