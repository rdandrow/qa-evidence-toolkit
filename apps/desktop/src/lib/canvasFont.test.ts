import { describe, expect, it, vi } from 'vitest'
import { CANVAS_FONT_FAMILY, CANVAS_FONT_WEIGHTS, loadCanvasFont } from './canvasFont'

describe('loadCanvasFont', () => {
  it('loads every weight the canvas draws with, in the canvas font', async () => {
    const load = vi.fn(async (font: string) => [{ weight: font.split(' ')[0] } as FontFace])

    await loadCanvasFont({ load })

    expect(CANVAS_FONT_FAMILY).toBe('Inter')
    expect(load.mock.calls.map(([font]) => font)).toEqual(
      CANVAS_FONT_WEIGHTS.map((weight) => `${weight} 16px Inter`),
    )
    // Regular for labels and text, bold for marker numerals.
    expect(CANVAS_FONT_WEIGHTS).toEqual([400, 700])
  })

  it('rejects when a weight is missing, rather than letting Konva draw in a fallback font', async () => {
    const load = vi.fn(async (font: string) => (font.startsWith('700') ? [] : [{ weight: '400' } as FontFace]))

    await expect(loadCanvasFont({ load })).rejects.toThrow('The canvas font (700 Inter) did not load')
  })

  it('rejects when the browser matches a weight to another face, as it does when one is not bundled', async () => {
    // With only the regular face declared, loading bold gives the regular one back.
    const load = vi.fn(async () => [{ weight: '400' } as FontFace])

    await expect(loadCanvasFont({ load })).rejects.toThrow('The canvas font (700 Inter) did not load')
  })
})
