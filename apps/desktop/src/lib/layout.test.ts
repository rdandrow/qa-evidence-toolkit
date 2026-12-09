import { describe, expect, it } from 'vitest'
import { computeLayout, displayScale, labelMetrics } from './layout'

describe('computeLayout', () => {
  describe('match-height', () => {
    it('scales both images to the shorter height, preserving aspect ratio', () => {
      const result = computeLayout({ width: 400, height: 300 }, { width: 800, height: 600 }, 'match-height')

      expect(result.a).toEqual({ x: 0, y: 0, width: 400, height: 300 })
      expect(result.b).toEqual({ x: 404, y: 0, width: 400, height: 300 })
      expect(result.canvas).toEqual({ width: 804, height: 300 })
    })

    it('does not upscale: the shorter image sets the target height', () => {
      const result = computeLayout({ width: 1000, height: 500 }, { width: 200, height: 100 }, 'match-height')

      expect(result.a.height).toBe(100)
      expect(result.a.width).toBe(200)
      expect(result.b.height).toBe(100)
      expect(result.b.width).toBe(200)
    })

    it('centers the shorter cell vertically when aspect ratios differ', () => {
      // a: 4:3 -> at target height 300, width 400. b: 1:1 -> at target height 300, width 300.
      const result = computeLayout({ width: 400, height: 300 }, { width: 300, height: 300 }, 'match-height', {
        gap: 0,
      })

      expect(result.canvas).toEqual({ width: 700, height: 300 })
      expect(result.a).toEqual({ x: 0, y: 0, width: 400, height: 300 })
      expect(result.b).toEqual({ x: 400, y: 0, width: 300, height: 300 })
    })
  })

  describe('match-width', () => {
    it('scales both images to the narrower width, preserving aspect ratio', () => {
      const result = computeLayout({ width: 400, height: 300 }, { width: 800, height: 400 }, 'match-width', {
        gap: 0,
      })

      // b scaled to width 400 -> height 200
      expect(result.a).toEqual({ x: 0, y: 0, width: 400, height: 300 })
      expect(result.b).toEqual({ x: 400, y: 50, width: 400, height: 200 })
      expect(result.canvas).toEqual({ width: 800, height: 300 })
    })
  })

  describe('fit', () => {
    it('letterboxes each image, centered, within a shared fixed canvas size', () => {
      // portrait 300x600 vs landscape 800x400, fit into an explicit 400x400 cell each
      const result = computeLayout({ width: 300, height: 600 }, { width: 800, height: 400 }, 'fit', {
        gap: 0,
        fitCanvas: { width: 400, height: 400 },
      })

      // a: contain-scale min(400/300, 400/600) = 0.6667 -> 200x400, centered horizontally in 400-wide cell
      expect(result.a.width).toBeCloseTo(200)
      expect(result.a.height).toBeCloseTo(400)
      expect(result.a.x).toBeCloseTo(100)
      expect(result.a.y).toBeCloseTo(0)

      // b: contain-scale min(400/800, 400/400) = 0.5 -> 400x200, centered vertically in its 400x400 cell
      // b's cell starts at x = 400 (cell width of a) + gap(0)
      expect(result.b.width).toBeCloseTo(400)
      expect(result.b.height).toBeCloseTo(200)
      expect(result.b.x).toBeCloseTo(400)
      expect(result.b.y).toBeCloseTo(100)

      expect(result.canvas).toEqual({ width: 800, height: 400 })
    })

    it('defaults the fit canvas to the bounding box of the two images when not given', () => {
      const result = computeLayout({ width: 100, height: 100 }, { width: 200, height: 50 }, 'fit', { gap: 0 })

      // default fitCanvas = { width: max(100,200)=200, height: max(100,50)=100 }
      expect(result.canvas).toEqual({ width: 400, height: 100 })
    })
  })

  describe('stretch', () => {
    it('stretches both images to fill a shared fixed canvas size, ignoring aspect ratio', () => {
      const result = computeLayout({ width: 300, height: 600 }, { width: 800, height: 400 }, 'stretch', {
        gap: 0,
        fitCanvas: { width: 400, height: 400 },
      })

      expect(result.a).toEqual({ x: 0, y: 0, width: 400, height: 400 })
      expect(result.b).toEqual({ x: 400, y: 0, width: 400, height: 400 })
      expect(result.canvas).toEqual({ width: 800, height: 400 })
    })

    it('defaults the shared size to the bounding box of the two images when not given', () => {
      const result = computeLayout({ width: 300, height: 600 }, { width: 800, height: 400 }, 'stretch', {
        gap: 0,
      })

      expect(result.a).toEqual({ x: 0, y: 0, width: 800, height: 600 })
      expect(result.b).toEqual({ x: 800, y: 0, width: 800, height: 600 })
      expect(result.canvas).toEqual({ width: 1600, height: 600 })
    })
  })

  describe('gap', () => {
    it('defaults to a small gap between the two images', () => {
      const result = computeLayout({ width: 100, height: 100 }, { width: 100, height: 100 }, 'match-height')

      expect(result.b.x).toBeGreaterThan(100)
      expect(result.canvas.width).toBe(100 + (result.b.x - 100) + 100)
    })

    it('honors a custom gap', () => {
      const result = computeLayout({ width: 100, height: 100 }, { width: 100, height: 100 }, 'match-height', {
        gap: 20,
      })

      expect(result.b.x).toBe(120)
      expect(result.canvas.width).toBe(220)
    })
  })
})

describe('computeLayout: whole pixels', () => {
  const numbers = (result: ReturnType<typeof computeLayout>) =>
    [result.canvas, result.a, result.b].flatMap((rect) => Object.values(rect))

  it('rounds a scaled image to whole pixels, so the canvas has a whole-pixel size', () => {
    // A phone capture beside a desktop one: 1170 * (900 / 2532) is 415.88.
    const result = computeLayout({ width: 1170, height: 2532 }, { width: 1440, height: 900 }, 'match-height')

    expect(result.a).toEqual({ x: 0, y: 0, width: 416, height: 900 })
    expect(result.b).toEqual({ x: 420, y: 0, width: 1440, height: 900 })
    expect(result.canvas).toEqual({ width: 1860, height: 900 })
  })

  it('rounds heights and the centering offset in match-width', () => {
    // b at width 300 is 99.9 tall.
    const result = computeLayout({ width: 300, height: 201 }, { width: 1000, height: 333 }, 'match-width', { gap: 0 })

    expect(result.b).toEqual({ x: 300, y: 51, width: 300, height: 100 })
    expect(result.canvas).toEqual({ width: 600, height: 201 })
  })

  it.each(['match-height', 'match-width', 'fit', 'stretch'] as const)('gives only whole numbers in %s', (mode) => {
    const result = computeLayout({ width: 301, height: 599 }, { width: 797, height: 401 }, mode, { gap: 3.4 })

    expect(numbers(result).filter((n) => !Number.isInteger(n))).toEqual([])
  })

  it('keeps a letterboxed image inside its cell after rounding', () => {
    const result = computeLayout({ width: 301, height: 599 }, { width: 797, height: 401 }, 'fit', { gap: 0 })

    // Each cell is the bounding box, 797 x 599.
    expect(result.a.x).toBeGreaterThanOrEqual(0)
    expect(result.a.x + result.a.width).toBeLessThanOrEqual(797)
    expect(result.b.x).toBeGreaterThanOrEqual(797)
    expect(result.b.x + result.b.width).toBeLessThanOrEqual(1594)
    expect(result.b.y + result.b.height).toBeLessThanOrEqual(599)
  })
})

describe('labelMetrics', () => {
  it('sizes the label in proportion to the images, so it looks the same at any resolution', () => {
    expect(labelMetrics(1000)).toEqual({ fontSize: 35, height: 70, padding: 12 })
    expect(labelMetrics(2000)).toEqual({ fontSize: 70, height: 140, padding: 23 })
  })

  it('keeps the label readable on a small comparison and restrained on a huge one', () => {
    expect(labelMetrics(120)).toEqual({ fontSize: 14, height: 28, padding: 5 })
    expect(labelMetrics(6000)).toEqual({ fontSize: 96, height: 192, padding: 32 })
  })
})

describe('computeLayout: labels', () => {
  const a = { width: 400, height: 300 }
  const b = { width: 800, height: 600 }

  it('has no label band when no labels are given', () => {
    expect(computeLayout(a, b, 'match-height').labels).toBeNull()
  })

  it('reserves a band above the images, one label area per image', () => {
    const result = computeLayout(a, b, 'match-height', { labels: { a: 'Expected', b: 'Actual' } })

    // Images 300 tall: the label is at its smallest, 14px in a 28px band.
    expect(result.labels).toEqual({
      fontSize: 14,
      padding: 5,
      a: { x: 0, y: 0, width: 400, height: 28, text: 'Expected' },
      b: { x: 404, y: 0, width: 400, height: 28, text: 'Actual' },
    })
    expect(result.a).toEqual({ x: 0, y: 28, width: 400, height: 300 })
    expect(result.b).toEqual({ x: 404, y: 28, width: 400, height: 300 })
    expect(result.canvas).toEqual({ width: 804, height: 328 })
  })

  it('sizes the band from the images, not from the labels', () => {
    const tall = computeLayout({ width: 1000, height: 2000 }, { width: 1000, height: 2000 }, 'match-height', {
      labels: { a: 'x', b: 'A much longer label than the other one' },
    })

    expect(tall.labels?.fontSize).toBe(70)
    expect(tall.a.y).toBe(140)
  })

  it('keeps the band while either label has text', () => {
    const result = computeLayout(a, b, 'match-height', { labels: { a: '', b: 'Actual' } })

    expect(result.labels).not.toBeNull()
    expect(result.a.y).toBe(28)
  })

  it('gives each label the text to draw: trimmed, and empty for a blank one', () => {
    const result = computeLayout(a, b, 'match-height', { labels: { a: '   ', b: '  Build 1.3 ' } })

    expect(result.labels?.a.text).toBe('')
    expect(result.labels?.b.text).toBe('Build 1.3')
  })

  it('drops the band when every label is blank', () => {
    const result = computeLayout(a, b, 'match-height', { labels: { a: '', b: '   ' } })

    expect(result).toEqual(computeLayout(a, b, 'match-height'))
  })

  it('spans the whole cell in fit mode, not only the letterboxed image', () => {
    const result = computeLayout({ width: 300, height: 600 }, { width: 800, height: 400 }, 'fit', {
      gap: 0,
      labels: { a: 'Expected', b: 'Actual' },
    })

    // Cells are the bounding box, 800 x 600; image a is letterboxed to 300 wide.
    expect(result.labels?.a).toMatchObject({ x: 0, width: 800 })
    expect(result.labels?.b).toMatchObject({ x: 800, width: 800 })
    expect(result.a).toMatchObject({ x: 250, width: 300 })
  })

  it('puts a vertically centered image below the band too', () => {
    const result = computeLayout(a, { width: 800, height: 400 }, 'match-width', {
      gap: 0,
      labels: { a: 'Expected', b: 'Actual' },
    })

    expect(result.a.y).toBe(28)
    expect(result.b.y).toBe(28 + 50)
  })
})

describe('displayScale', () => {
  const canvas = { width: 4000, height: 1000 }

  it('shrinks a wide canvas to the available width', () => {
    expect(displayScale(canvas, { width: 1000, height: 2000 })).toBe(0.25)
  })

  it('shrinks a tall canvas to the available height when that is tighter', () => {
    expect(displayScale({ width: 1000, height: 3000 }, { width: 2000, height: 600 })).toBe(0.2)
  })

  it('never enlarges a canvas that already fits', () => {
    expect(displayScale({ width: 400, height: 300 }, { width: 2000, height: 2000 })).toBe(1)
  })

  it.each([
    { width: 0, height: 800 },
    { width: 800, height: 0 },
    { width: Number.NaN, height: 800 },
  ])('keeps native size while the available space is unknown (%o)', (available) => {
    expect(displayScale(canvas, available)).toBe(1)
  })
})
