import { describe, expect, it } from 'vitest'
import {
  createArrow,
  createEllipse,
  createFreehand,
  createMarker,
  createRect,
  createText,
  type AnnotationStyle,
} from './annotations'
import {
  annotationBounds,
  onEmptyPanel,
  placementsFor,
  reconcileAnnotations,
  type Placements,
} from './annotationPlacement'

const style: AnnotationStyle = { color: '#ff0000', strokeWidth: 4 }

// Expected (A) at 0..100 wide, Actual (B) at 110..210, both 100 tall.
const drawnOn = {
  A: { image: 'a.png', rect: { x: 0, y: 0, width: 100, height: 100 } },
  B: { image: 'b.png', rect: { x: 110, y: 0, width: 100, height: 100 } },
} satisfies Placements

const onA = createRect('onA', { x: 10, y: 10 }, { x: 30, y: 40 }, style)
const onB = createRect('onB', { x: 120, y: 10 }, { x: 150, y: 40 }, style)
const acrossDivider = createArrow('across', { x: 90, y: 50 }, { x: 130, y: 50 }, style)

describe('annotationBounds', () => {
  it('covers each kind’s geometry, in canvas coordinates', () => {
    expect(annotationBounds(createRect('r', { x: 10, y: 20 }, { x: 40, y: 60 }, style))).toEqual({
      x: 10,
      y: 20,
      width: 30,
      height: 40,
    })
    expect(annotationBounds(createEllipse('e', { x: 0, y: 0 }, { x: 40, y: 20 }, style))).toEqual({
      x: 0,
      y: 0,
      width: 40,
      height: 20,
    })
    expect(annotationBounds(createArrow('a', { x: 50, y: 50 }, { x: 20, y: 80 }, style))).toEqual({
      x: 20,
      y: 50,
      width: 30,
      height: 30,
    })
    const stroke = createFreehand('f', [{ x: 5, y: 5 }, { x: 9, y: 1 }, { x: 2, y: 7 }], style)
    expect(annotationBounds(stroke)).toEqual({ x: 2, y: 1, width: 7, height: 6 })
    expect(annotationBounds(createMarker('m', { x: 50, y: 50 }, 1, style))).toMatchObject({
      x: 50 - 16,
      width: 32,
    })
  })

  it('places text by its origin, since its rendered size is unknown here', () => {
    expect(annotationBounds(createText('t', { x: 7, y: 9 }, 'Hello', style))).toEqual({
      x: 7,
      y: 9,
      width: 0,
      height: 0,
    })
  })
})

describe('reconcileAnnotations: staying on the canvas', () => {
  // A 30px label band above two 100x100 images, then the band goes.
  const withBand = {
    A: { image: 'a.png', rect: { x: 0, y: 30, width: 100, height: 100 } },
    B: { image: 'b.png', rect: { x: 110, y: 30, width: 100, height: 100 } },
  } satisfies Placements

  it('keeps a shape drawn in the band at the top edge when the band goes', () => {
    const inBand = createRect('r', { x: 20, y: 5 }, { x: 60, y: 25 }, style)

    const [moved] = reconcileAnnotations([inBand], withBand, drawnOn)

    // Moved up with its image it would sit at y -25: it stops at the top instead.
    expect(moved).toMatchObject({ x: 20, y: 0, width: 40, height: 20 })
  })

  it('keeps the whole of a marker and of a line on the canvas, not only their origin', () => {
    const marker = createMarker('m', { x: 130, y: 12 }, 1, style)
    const arrow = createArrow('a', { x: 30, y: 25 }, { x: 60, y: 5 }, style)

    const [movedMarker, movedArrow] = reconcileAnnotations([marker, arrow], withBand, drawnOn)

    expect(annotationBounds(movedMarker).y).toBe(0)
    expect(annotationBounds(movedArrow).y).toBe(0)
  })

  it('does not move a shape that is already on the canvas', () => {
    const onImage = createRect('r', { x: 20, y: 50 }, { x: 60, y: 80 }, style)

    const [moved] = reconcileAnnotations([onImage], withBand, drawnOn)

    expect(moved).toMatchObject({ x: 20, y: 20 })
  })
})

describe('onEmptyPanel: whether an export cuts an annotation', () => {
  const withPanel = { A: drawnOn.A, B: { ...drawnOn.B, image: null } } satisfies Placements

  it.each([
    ['on the panel', onB, true],
    ['partly on it', acrossDivider, true],
    ['in the label band above it', createMarker('m', { x: 150, y: -10 }, 1, style), true],
    ['on an image', onA, false],
  ])('%s', (_, annotation, cut) => {
    expect(onEmptyPanel(annotation, withPanel)).toBe(cut)
  })

  it('is never so when every slot has its image', () => {
    expect([onA, onB, acrossDivider].some((a) => onEmptyPanel(a, drawnOn))).toBe(false)
  })
})

describe('placementsFor', () => {
  const image = (dataUrl: string, width: number, height: number) => ({
    name: dataUrl,
    dataUrl,
    width,
    height,
  })

  it('is null while no image is loaded', () => {
    expect(placementsFor({ A: null, B: null }, 'match-height')).toBeNull()
  })

  it('places the panels of missing images too, with no image', () => {
    const placements = placementsFor({ A: null, B: image('b', 100, 100), C: null }, 'match-height')

    expect(placements).toEqual({
      A: { image: null, rect: { x: 0, y: 0, width: 100, height: 100 } },
      B: { image: 'b', rect: { x: 104, y: 0, width: 100, height: 100 } },
      C: { image: null, rect: { x: 208, y: 0, width: 100, height: 100 } },
    })
  })

  it('records each image and where the layout draws it', () => {
    const placements = placementsFor(
      { A: image('a', 400, 300), B: image('b', 800, 600) },
      'match-height',
    )

    expect(placements).toEqual({
      A: { image: 'a', rect: { x: 0, y: 0, width: 400, height: 300 } },
      B: { image: 'b', rect: { x: 404, y: 0, width: 400, height: 300 } },
    })
  })

  it('places the images below the label band when there are labels', () => {
    const placements = placementsFor(
      { A: image('a', 400, 300), B: image('b', 800, 600) },
      'match-height',
      { A: 'Expected', B: '' },
    )

    expect(placements?.A?.rect).toEqual({ x: 0, y: 28, width: 400, height: 300 })
    expect(placements?.B?.rect).toEqual({ x: 404, y: 28, width: 400, height: 300 })
  })
})

describe('reconcileAnnotations', () => {
  it('returns the same list when no image moved or changed', () => {
    const annotations = [onA, onB, acrossDivider]

    expect(reconcileAnnotations(annotations, drawnOn, drawnOn)).toBe(annotations)
  })

  it('keeps the annotations on an unchanged image and drops those on the replaced one', () => {
    const now: Placements = { ...drawnOn, B: { ...drawnOn.B, image: 'b2.png' } }

    expect(reconcileAnnotations([onA, onB], drawnOn, now)).toEqual([onA])
  })

  it('assigns an annotation crossing the divider to the image it overlaps most', () => {
    // The arrow spans x 90..130: 10px over A, 20px over B.
    const bReplaced: Placements = { ...drawnOn, B: { ...drawnOn.B, image: 'b2.png' } }
    const aReplaced: Placements = { ...drawnOn, A: { ...drawnOn.A, image: 'a2.png' } }

    expect(reconcileAnnotations([acrossDivider, onA], drawnOn, bReplaced)).toEqual([onA])
    expect(reconcileAnnotations([acrossDivider], drawnOn, aReplaced)).toEqual([acrossDivider])
  })

  it('decides by overlap, not by which image’s center is nearer', () => {
    // A is tall (0..300), B short (0..100). Both annotations sit mostly on A, near its top
    // right corner, so their centers are nearer B's center than A's.
    const tallA = {
      A: { image: 'a.png', rect: { x: 0, y: 0, width: 100, height: 300 } },
      B: { image: 'b.png', rect: { x: 110, y: 0, width: 100, height: 100 } },
    } satisfies Placements
    const box = createRect('box', { x: 50, y: 0 }, { x: 140, y: 10 }, style) // 50px on A, 30 on B
    const note = createText('note', { x: 99, y: 10 }, 'Typo', style) // a point inside A
    const bReplaced: Placements = { ...tallA, B: { ...tallA.B, image: 'b2.png' } }

    expect(reconcileAnnotations([box, note], tallA, bReplaced)).toEqual([box, note])
  })

  it('keeps an annotation that reaches past its image’s edge when only the layout changes', () => {
    // A marker centered near A's top edge pokes above it.
    const edgeMarker = createMarker('m', { x: 50, y: 5 }, 1, style)
    const moved: Placements = { ...drawnOn, A: { ...drawnOn.A, rect: { x: 0, y: 20, width: 100, height: 100 } } }

    expect(reconcileAnnotations([edgeMarker], drawnOn, moved)).toEqual([{ ...edgeMarker, y: 25 }])
  })

  it('keeps an annotation that touches no image, moving it with the nearest one', () => {
    // In the gap between A (0..100) and B (110..210), nearer to A.
    const inGap = createText('t', { x: 103, y: 50 }, 'gap', style)
    const moved: Placements = { ...drawnOn, A: { ...drawnOn.A, rect: { x: 0, y: 20, width: 100, height: 100 } } }

    expect(reconcileAnnotations([inGap], drawnOn, moved)).toEqual([{ ...inGap, y: 70 }])
  })

  it('moves and scales a kept annotation with its image, stroke included', () => {
    // A is now drawn twice as large, starting at (5, 20).
    const now: Placements = {
      A: { image: 'a.png', rect: { x: 5, y: 20, width: 200, height: 200 } },
      B: { image: 'b2.png', rect: { x: 215, y: 0, width: 300, height: 300 } },
    }

    expect(reconcileAnnotations([onA], drawnOn, now)).toEqual([
      { ...onA, x: 25, y: 40, width: 40, height: 60, strokeWidth: 8 },
    ])
  })

  it('moves annotations on both images when only the layout changed (a mode switch)', () => {
    const now: Placements = {
      A: { image: 'a.png', rect: { x: 0, y: 10, width: 50, height: 50 } },
      B: { image: 'b.png', rect: { x: 54, y: 0, width: 100, height: 100 } },
    }

    const [a, b] = reconcileAnnotations([onA, onB], drawnOn, now)

    expect(a).toMatchObject({ x: 5, y: 15, width: 10, height: 15, strokeWidth: 2 })
    expect(b).toMatchObject({ x: 64, y: 10, width: 30, height: 30, strokeWidth: 4 })
  })

  it('rescales when only an image’s width changes (a stretch)', () => {
    const now: Placements = { ...drawnOn, A: { ...drawnOn.A, rect: { x: 0, y: 0, width: 50, height: 100 } } }

    expect(reconcileAnnotations([onA], drawnOn, now)).toEqual([
      // Halfway between the two scales (their geometric mean), so stretching back restores it.
      { ...onA, x: 5, y: 10, width: 10, height: 30, strokeWidth: 4 * Math.sqrt(0.5) },
    ])
  })

  it('scales markers and text with their image', () => {
    const marker = createMarker('m', { x: 50, y: 50 }, 1, style)
    const text = createText('t', { x: 20, y: 20 }, 'Typo', style)
    const now: Placements = { ...drawnOn, A: { ...drawnOn.A, rect: { x: 0, y: 0, width: 50, height: 50 } } }

    const [m, t] = reconcileAnnotations([marker, text], drawnOn, now)

    expect(m).toMatchObject({ x: 25, y: 25, radius: marker.radius / 2 })
    expect(t).toMatchObject({ x: 10, y: 10, fontSize: text.fontSize / 2 })
  })

  it('drops the annotations of an image that was cleared or removed, and keeps the rest', () => {
    const cleared: Placements = { A: drawnOn.A, B: { ...drawnOn.B, image: null } }

    expect(reconcileAnnotations([onA, onB], drawnOn, cleared)).toEqual([onA])
    expect(reconcileAnnotations([onA, onB], drawnOn, { A: drawnOn.A })).toEqual([onA])
  })

  describe('drawn over an empty panel', () => {
    const withPanel = { ...drawnOn, B: { ...drawnOn.B, image: null } } satisfies Placements

    it('goes when the slot is removed, instead of staying where the canvas no longer is', () => {
      expect(reconcileAnnotations([onA, onB], withPanel, { A: drawnOn.A })).toEqual([onA])
    })

    it('stays in place on the image that arrives, scaled with it', () => {
      const arrived: Placements = {
        A: drawnOn.A,
        B: { image: 'b.png', rect: { x: 110, y: 0, width: 50, height: 50 } },
      }

      const [kept] = reconcileAnnotations([onB], withPanel, arrived)

      expect(kept).toMatchObject({ x: 115, y: 5, width: 15, height: 15 })
    })
  })

  it('gets every size back after a stretch is undone, strokes and markers included', () => {
    const marker = createMarker('m', { x: 50, y: 50 }, 1, style)
    const text = createText('t', { x: 20, y: 20 }, 'Typo', style)
    const wide: Placements = { ...drawnOn, A: { ...drawnOn.A, rect: { x: 0, y: 0, width: 200, height: 50 } } }
    const tall: Placements = { ...drawnOn, A: { ...drawnOn.A, rect: { x: 0, y: 0, width: 50, height: 100 } } }
    const all = [onA, marker, text]

    const round = [wide, drawnOn, tall, drawnOn].reduce<{ from: Placements; list: typeof all }>(
      ({ from, list }, to) => ({ from: to, list: reconcileAnnotations(list, from, to) as typeof all }),
      { from: drawnOn, list: all },
    ).list

    expect(round[0].strokeWidth).toBeCloseTo(onA.strokeWidth)
    expect(round[1]).toMatchObject({ x: 50, y: 50, radius: expect.closeTo(marker.radius) })
    expect(round[2]).toMatchObject({ x: 20, y: 20, fontSize: expect.closeTo(text.fontSize) })
  })

  it('leaves annotations alone when an image joins without moving the others', () => {
    const annotations = [onA, onB]
    const now: Placements = {
      ...drawnOn,
      C: { image: 'c.png', rect: { x: 220, y: 0, width: 100, height: 100 } },
    }

    expect(reconcileAnnotations(annotations, drawnOn, now)).toBe(annotations)
  })

  it('gives an annotation to the one image it overlaps most of three', () => {
    const three = {
      ...drawnOn,
      C: { image: 'c.png', rect: { x: 220, y: 0, width: 100, height: 100 } },
    } satisfies Placements
    const onC = createRect('onC', { x: 200, y: 10 }, { x: 260, y: 40 }, style) // 10px on B, 40 on C

    expect(reconcileAnnotations([onA, onB, onC], three, { A: three.A, B: three.B })).toEqual([onA, onB])
    expect(reconcileAnnotations([onA, onB, onC], three, { A: three.A, C: three.C })).toEqual([onA, onC])
  })

  it('drops everything when both images were replaced', () => {
    const now: Placements = {
      A: { ...drawnOn.A, image: 'new-a.png' },
      B: { ...drawnOn.B, image: 'new-b.png' },
    }

    expect(reconcileAnnotations([onA, onB], drawnOn, now)).toEqual([])
  })
})
