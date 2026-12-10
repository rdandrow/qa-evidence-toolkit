import { describe, expect, it } from 'vitest'
import { computeLayout, displayScale, labelMetrics } from './layout'

describe('computeLayout', () => {
  describe('match-height', () => {
    it('scales both images to the shorter height, preserving aspect ratio', () => {
      const result = computeLayout([{ width: 400, height: 300 }, { width: 800, height: 600 }], 'match-height')

      expect(result.images[0]!).toEqual({ x: 0, y: 0, width: 400, height: 300 })
      expect(result.images[1]!).toEqual({ x: 404, y: 0, width: 400, height: 300 })
      expect(result.canvas).toEqual({ width: 804, height: 300 })
    })

    it('does not upscale: the shorter image sets the target height', () => {
      const result = computeLayout([{ width: 1000, height: 500 }, { width: 200, height: 100 }], 'match-height')

      expect(result.images[0]!.height).toBe(100)
      expect(result.images[0]!.width).toBe(200)
      expect(result.images[1]!.height).toBe(100)
      expect(result.images[1]!.width).toBe(200)
    })

    it('centers the shorter cell vertically when aspect ratios differ', () => {
      // a: 4:3 -> at target height 300, width 400. b: 1:1 -> at target height 300, width 300.
      const result = computeLayout([{ width: 400, height: 300 }, { width: 300, height: 300 }], 'match-height', {
        gap: 0,
      })

      expect(result.canvas).toEqual({ width: 700, height: 300 })
      expect(result.images[0]!).toEqual({ x: 0, y: 0, width: 400, height: 300 })
      expect(result.images[1]!).toEqual({ x: 400, y: 0, width: 300, height: 300 })
    })
  })

  describe('match-width', () => {
    it('scales both images to the narrower width, preserving aspect ratio', () => {
      const result = computeLayout([{ width: 400, height: 300 }, { width: 800, height: 400 }], 'match-width', {
        gap: 0,
      })

      // b scaled to width 400 -> height 200
      expect(result.images[0]!).toEqual({ x: 0, y: 0, width: 400, height: 300 })
      expect(result.images[1]!).toEqual({ x: 400, y: 50, width: 400, height: 200 })
      expect(result.canvas).toEqual({ width: 800, height: 300 })
    })
  })

  describe('fit', () => {
    it('letterboxes each image, centered, within a shared fixed canvas size', () => {
      // portrait 300x600 vs landscape 800x400, fit into an explicit 400x400 cell each
      const result = computeLayout([{ width: 300, height: 600 }, { width: 800, height: 400 }], 'fit', {
        gap: 0,
        fitCanvas: { width: 400, height: 400 },
      })

      // a: contain-scale min(400/300, 400/600) = 0.6667 -> 200x400, centered horizontally in 400-wide cell
      expect(result.images[0]!.width).toBeCloseTo(200)
      expect(result.images[0]!.height).toBeCloseTo(400)
      expect(result.images[0]!.x).toBeCloseTo(100)
      expect(result.images[0]!.y).toBeCloseTo(0)

      // b: contain-scale min(400/800, 400/400) = 0.5 -> 400x200, centered vertically in its 400x400 cell
      // b's cell starts at x = 400 (cell width of a) + gap(0)
      expect(result.images[1]!.width).toBeCloseTo(400)
      expect(result.images[1]!.height).toBeCloseTo(200)
      expect(result.images[1]!.x).toBeCloseTo(400)
      expect(result.images[1]!.y).toBeCloseTo(100)

      expect(result.canvas).toEqual({ width: 800, height: 400 })
    })

    it('defaults the fit canvas to the bounding box of the two images when not given', () => {
      const result = computeLayout([{ width: 100, height: 100 }, { width: 200, height: 50 }], 'fit', { gap: 0 })

      // default fitCanvas = { width: max(100,200)=200, height: max(100,50)=100 }
      expect(result.canvas).toEqual({ width: 400, height: 100 })
    })
  })

  describe('stretch', () => {
    it('stretches both images to fill a shared fixed canvas size, ignoring aspect ratio', () => {
      const result = computeLayout([{ width: 300, height: 600 }, { width: 800, height: 400 }], 'stretch', {
        gap: 0,
        fitCanvas: { width: 400, height: 400 },
      })

      expect(result.images[0]!).toEqual({ x: 0, y: 0, width: 400, height: 400 })
      expect(result.images[1]!).toEqual({ x: 400, y: 0, width: 400, height: 400 })
      expect(result.canvas).toEqual({ width: 800, height: 400 })
    })

    it('defaults the shared size to the bounding box of the two images when not given', () => {
      const result = computeLayout([{ width: 300, height: 600 }, { width: 800, height: 400 }], 'stretch', {
        gap: 0,
      })

      expect(result.images[0]!).toEqual({ x: 0, y: 0, width: 800, height: 600 })
      expect(result.images[1]!).toEqual({ x: 800, y: 0, width: 800, height: 600 })
      expect(result.canvas).toEqual({ width: 1600, height: 600 })
    })
  })

  describe('gap', () => {
    it('defaults to a small gap between the two images', () => {
      const result = computeLayout([{ width: 100, height: 100 }, { width: 100, height: 100 }], 'match-height')

      expect(result.images[1]!.x).toBeGreaterThan(100)
      expect(result.canvas.width).toBe(100 + (result.images[1]!.x - 100) + 100)
    })

    it('honors a custom gap', () => {
      const result = computeLayout([{ width: 100, height: 100 }, { width: 100, height: 100 }], 'match-height', {
        gap: 20,
      })

      expect(result.images[1]!.x).toBe(120)
      expect(result.canvas.width).toBe(220)
    })
  })
})

describe('computeLayout: whole pixels', () => {
  const numbers = (result: ReturnType<typeof computeLayout>) =>
    [result.canvas, ...result.cells, ...result.images.map((image) => image!)].flatMap((rect) => Object.values(rect))

  it('rounds a scaled image to whole pixels, so the canvas has a whole-pixel size', () => {
    // A phone capture beside a desktop one: 1170 * (900 / 2532) is 415.88.
    const result = computeLayout([{ width: 1170, height: 2532 }, { width: 1440, height: 900 }], 'match-height')

    expect(result.images[0]!).toEqual({ x: 0, y: 0, width: 416, height: 900 })
    expect(result.images[1]!).toEqual({ x: 420, y: 0, width: 1440, height: 900 })
    expect(result.canvas).toEqual({ width: 1860, height: 900 })
  })

  it('rounds heights and the centering offset in match-width', () => {
    // b at width 300 is 99.9 tall.
    const result = computeLayout([{ width: 300, height: 201 }, { width: 1000, height: 333 }], 'match-width', { gap: 0 })

    expect(result.images[1]!).toEqual({ x: 300, y: 51, width: 300, height: 100 })
    expect(result.canvas).toEqual({ width: 600, height: 201 })
  })

  it.each(['match-height', 'match-width', 'fit', 'stretch'] as const)('gives only whole numbers in %s', (mode) => {
    const result = computeLayout([{ width: 301, height: 599 }, { width: 797, height: 401 }], mode, { gap: 3.4 })

    expect(numbers(result).filter((n) => !Number.isInteger(n))).toEqual([])
  })

  it('keeps a letterboxed image inside its cell after rounding', () => {
    const result = computeLayout([{ width: 301, height: 599 }, { width: 797, height: 401 }], 'fit', { gap: 0 })

    // Each cell is the bounding box, 797 x 599.
    expect(result.images[0]!.x).toBeGreaterThanOrEqual(0)
    expect(result.images[0]!.x + result.images[0]!.width).toBeLessThanOrEqual(797)
    expect(result.images[1]!.x).toBeGreaterThanOrEqual(797)
    expect(result.images[1]!.x + result.images[1]!.width).toBeLessThanOrEqual(1594)
    expect(result.images[1]!.y + result.images[1]!.height).toBeLessThanOrEqual(599)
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
    expect(computeLayout([a, b], 'match-height').labels).toBeNull()
  })

  it('reserves a band above the images, one label area per image', () => {
    const result = computeLayout([a, b], 'match-height', { labels: ['Expected', 'Actual'] })

    // Images 300 tall: the label is at its smallest, 14px in a 28px band.
    expect(result.labels).toEqual({
      fontSize: 14,
      padding: 5,
      areas: [
        { x: 0, y: 0, width: 400, height: 28, text: 'Expected' },
        { x: 404, y: 0, width: 400, height: 28, text: 'Actual' },
      ],
    })
    expect(result.images[0]!).toEqual({ x: 0, y: 28, width: 400, height: 300 })
    expect(result.images[1]!).toEqual({ x: 404, y: 28, width: 400, height: 300 })
    expect(result.canvas).toEqual({ width: 804, height: 328 })
  })

  it('sizes the band from the images, not from the labels', () => {
    const tall = computeLayout([{ width: 1000, height: 2000 }, { width: 1000, height: 2000 }], 'match-height', {
      labels: ['x', 'A much longer label than the other one'],
    })

    expect(tall.labels?.fontSize).toBe(70)
    expect(tall.images[0]!.y).toBe(140)
  })

  it('keeps the band while either label has text', () => {
    const result = computeLayout([a, b], 'match-height', { labels: ['', 'Actual'] })

    expect(result.labels).not.toBeNull()
    expect(result.images[0]!.y).toBe(28)
  })

  it('gives each label the text to draw: trimmed, and empty for a blank one', () => {
    const result = computeLayout([a, b], 'match-height', { labels: ['   ', '  Build 1.3 '] })

    expect(result.labels?.areas[0].text).toBe('')
    expect(result.labels?.areas[1].text).toBe('Build 1.3')
  })

  it('drops the band when every label is blank', () => {
    const result = computeLayout([a, b], 'match-height', { labels: ['', '   '] })

    expect(result).toEqual(computeLayout([a, b], 'match-height'))
  })

  it('spans the whole cell in fit mode, not only the letterboxed image', () => {
    const result = computeLayout([{ width: 300, height: 600 }, { width: 800, height: 400 }], 'fit', {
      gap: 0,
      labels: ['Expected', 'Actual'],
    })

    // Cells are the bounding box, 800 x 600; image a is letterboxed to 300 wide.
    expect(result.labels?.areas[0]).toMatchObject({ x: 0, width: 800 })
    expect(result.labels?.areas[1]).toMatchObject({ x: 800, width: 800 })
    expect(result.images[0]!).toMatchObject({ x: 250, width: 300 })
  })

  it('puts a vertically centered image below the band too', () => {
    const result = computeLayout([a, { width: 800, height: 400 }], 'match-width', {
      gap: 0,
      labels: ['Expected', 'Actual'],
    })

    expect(result.images[0]!.y).toBe(28)
    expect(result.images[1]!.y).toBe(28 + 50)
  })
})

const MODES = ['match-height', 'match-width', 'fit', 'stretch'] as const

describe('computeLayout: more than two images', () => {
  const figma = { width: 400, height: 800 }
  const ios = { width: 1170, height: 2532 }
  const desktop = { width: 1440, height: 900 }

  it('lays the images out in one row, in order, with a gap between each', () => {
    const square = { width: 100, height: 100 }

    const result = computeLayout([square, square, square, square], 'match-height', { gap: 10 })

    expect(result.images.map((image) => image!.x)).toEqual([0, 110, 220, 330])
    expect(result.canvas).toEqual({ width: 430, height: 100 })
  })

  it('scales every image to the shortest, or the narrowest, of them all', () => {
    const heights = computeLayout([figma, ios, desktop], 'match-height').images.map((image) => image!.height)
    const widths = computeLayout([figma, ios, desktop], 'match-width').images.map((image) => image!.width)

    expect(heights).toEqual([800, 800, 800])
    expect(widths).toEqual([400, 400, 400])
  })

  it('gives fit and stretch one cell size that holds every image', () => {
    for (const mode of ['fit', 'stretch'] as const) {
      const sizes = computeLayout([figma, ios, desktop], mode).cells.map(({ width, height }) => ({ width, height }))
      expect(sizes).toEqual(Array(3).fill({ width: 1440, height: 2532 }))
    }
  })

  it('gives each image its own label area over its cell', () => {
    const { cells, labels } = computeLayout([figma, ios, desktop], 'match-height', {
      labels: ['Figma', '', 'Web'],
    })

    expect(labels!.areas.map((area) => area.text)).toEqual(['Figma', '', 'Web'])
    expect(labels!.areas.map(({ x, width }) => ({ x, width }))).toEqual(cells.map(({ x, width }) => ({ x, width })))
  })

  it.each(MODES)('keeps extreme aspect ratios whole, visible and inside their cells in %s', (mode) => {
    const extremes = [
      { width: 10_000, height: 10 },
      { width: 10, height: 10_000 },
      { width: 390, height: 844 },
    ]

    const { canvas, cells, images } = computeLayout(extremes, mode, { labels: ['wide', 'tall', 'phone'] })

    images.forEach((image, i) => {
      const cell = cells[i]
      for (const n of [...Object.values(image!), ...Object.values(cell)]) expect(Number.isInteger(n)).toBe(true)
      expect(image!.width).toBeGreaterThanOrEqual(1)
      expect(image!.height).toBeGreaterThanOrEqual(1)
      expect(image!.x).toBeGreaterThanOrEqual(cell.x)
      expect(image!.y).toBeGreaterThanOrEqual(cell.y)
      expect(image!.x + image!.width).toBeLessThanOrEqual(cell.x + cell.width)
      expect(image!.y + image!.height).toBeLessThanOrEqual(cell.y + cell.height)
      expect(cell.x + cell.width).toBeLessThanOrEqual(i === 2 ? canvas.width : cells[i + 1].x)
      expect(cell.y + cell.height).toBeLessThanOrEqual(canvas.height)
    })
  })
})

describe('computeLayout: missing images', () => {
  const phone = { width: 390, height: 844 }
  const desktop = { width: 1440, height: 900 }

  it('gives a missing image a panel the size of the first loaded image', () => {
    const result = computeLayout([null, phone], 'match-height', { gap: 0 })

    expect(result.images).toEqual([null, { x: 390, y: 0, width: 390, height: 844 }])
    expect(result.cells[0]).toEqual({ x: 0, y: 0, width: 390, height: 844 })
    expect(result.canvas).toEqual({ width: 780, height: 844 })

    // With more than one loaded, it's the first that counts: the phone, not the desktop.
    const { cells } = computeLayout([null, phone, desktop], 'match-height')
    expect(cells[0]).toMatchObject({ width: cells[1].width, height: cells[1].height })
    expect(cells[0].width).not.toBe(cells[2].width)
  })

  it.each(MODES)('never lets a missing image change the size of the loaded ones in %s', (mode) => {
    const size = (rect: { width: number; height: number } | null) => rect && [rect.width, rect.height]
    const without = computeLayout([phone, desktop], mode)

    const withEmpty = computeLayout([phone, null, desktop, null], mode)

    expect([withEmpty.images[0], withEmpty.images[2]].map(size)).toEqual(without.images.map(size))
    expect([withEmpty.cells[0], withEmpty.cells[2]].map(size)).toEqual(without.cells.map(size))
    expect(withEmpty.canvas.height).toBe(without.canvas.height)
  })

  it('keeps a label area for a missing image', () => {
    const { labels } = computeLayout([phone, null], 'match-height', { labels: ['Phone', 'Actual'] })

    expect(labels?.areas[1].text).toBe('Actual')
  })

  it('reserves no band for the label of a missing image alone, since an export would not have it', () => {
    const result = computeLayout([phone, null], 'match-height', { labels: ['', 'Actual'] })

    expect(result.labels).toBeNull()
    expect(result.canvas.height).toBe(844)
  })

  it('refuses to lay out nothing', () => {
    expect(() => computeLayout([null, null], 'fit')).toThrow('at least one image')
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
