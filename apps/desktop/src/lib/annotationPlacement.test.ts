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
  placementsFor,
  reconcileAnnotations,
  type Placements,
} from './annotationPlacement'

const style: AnnotationStyle = { color: '#ff0000', strokeWidth: 4 }

// Expected (A) at 0..100 wide, Actual (B) at 110..210, both 100 tall.
const drawnOn: Placements = {
  A: { image: 'a.png', rect: { x: 0, y: 0, width: 100, height: 100 } },
  B: { image: 'b.png', rect: { x: 110, y: 0, width: 100, height: 100 } },
}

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

describe('placementsFor', () => {
  const image = (dataUrl: string, width: number, height: number) => ({
    name: dataUrl,
    dataUrl,
    width,
    height,
  })

  it('is null until both images are loaded', () => {
    expect(placementsFor({ A: image('a', 10, 10), B: null }, 'match-height')).toBeNull()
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

  it('drops an annotation that crosses the divider once either image changes', () => {
    const now: Placements = { ...drawnOn, B: { ...drawnOn.B, image: 'b2.png' } }

    expect(reconcileAnnotations([acrossDivider, onA], drawnOn, now)).toEqual([onA])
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
      { ...onA, x: 5, y: 10, width: 10, height: 30, strokeWidth: 2 },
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

  it('drops everything when both images were replaced', () => {
    const now: Placements = {
      A: { ...drawnOn.A, image: 'new-a.png' },
      B: { ...drawnOn.B, image: 'new-b.png' },
    }

    expect(reconcileAnnotations([onA, onB], drawnOn, now)).toEqual([])
  })
})
