import { describe, expect, it } from 'vitest'
import {
  createArrow,
  createEllipse,
  createFreehand,
  createMarker,
  createRect,
  createText,
  DEFAULT_FONT_SIZE,
  DEFAULT_MARKER_RADIUS,
  DEFAULT_STYLE,
  moveAnnotation,
  nextMarkerNumber,
  transformAnnotation,
  type Annotation,
  type AnnotationStyle,
} from './annotations'

const style: AnnotationStyle = { color: '#00ff00', strokeWidth: 3 }

describe('createRect', () => {
  it('builds a rect from a top-left to bottom-right drag', () => {
    expect(createRect('r1', { x: 10, y: 20 }, { x: 110, y: 70 }, style)).toEqual({
      id: 'r1',
      kind: 'rect',
      x: 10,
      y: 20,
      width: 100,
      height: 50,
      color: '#00ff00',
      strokeWidth: 3,
    })
  })

  it('normalizes a drag toward the top-left into a positive size', () => {
    const rect = createRect('r1', { x: 110, y: 70 }, { x: 10, y: 20 }, style)

    expect(rect).toMatchObject({ x: 10, y: 20, width: 100, height: 50 })
  })
})

describe('createEllipse', () => {
  it('centers the ellipse in the dragged box, with half-size radii', () => {
    const ellipse = createEllipse('e1', { x: 100, y: 80 }, { x: 0, y: 0 }, style)

    expect(ellipse).toEqual({
      id: 'e1',
      kind: 'ellipse',
      x: 50,
      y: 40,
      radiusX: 50,
      radiusY: 40,
      color: '#00ff00',
      strokeWidth: 3,
    })
  })
})

describe('createArrow', () => {
  it('starts at the drag start, with the end point relative to it', () => {
    expect(createArrow('a1', { x: 10, y: 20 }, { x: 5, y: 60 }, style)).toEqual({
      id: 'a1',
      kind: 'arrow',
      x: 10,
      y: 20,
      points: [0, 0, -5, 40],
      color: '#00ff00',
      strokeWidth: 3,
    })
  })
})

describe('createFreehand', () => {
  it('anchors at the first point and stores every point relative to it', () => {
    const stroke = createFreehand(
      'f1',
      [
        { x: 10, y: 10 },
        { x: 12, y: 15 },
        { x: 8, y: 20 },
      ],
      style,
    )

    expect(stroke).toEqual({
      id: 'f1',
      kind: 'freehand',
      x: 10,
      y: 10,
      points: [0, 0, 2, 5, -2, 10],
      color: '#00ff00',
      strokeWidth: 3,
    })
  })

  it('rejects an empty stroke', () => {
    expect(() => createFreehand('f1', [], style)).toThrow(/at least one point/)
  })
})

describe('createText', () => {
  it('places text at the click point with the default font size', () => {
    expect(createText('t1', { x: 30, y: 40 }, 'Wrong color', style)).toEqual({
      id: 't1',
      kind: 'text',
      x: 30,
      y: 40,
      text: 'Wrong color',
      fontSize: DEFAULT_FONT_SIZE,
      color: '#00ff00',
      strokeWidth: 3,
    })
  })
})

describe('createMarker', () => {
  it('centers a numbered marker on the click point with the default radius', () => {
    expect(createMarker('m1', { x: 30, y: 40 }, 2, style)).toEqual({
      id: 'm1',
      kind: 'marker',
      x: 30,
      y: 40,
      number: 2,
      radius: DEFAULT_MARKER_RADIUS,
      color: '#00ff00',
      strokeWidth: 3,
    })
  })
})

describe('DEFAULT_STYLE', () => {
  it('is a plain color and a positive stroke width', () => {
    expect(DEFAULT_STYLE.color).toMatch(/^#[0-9a-f]{6}$/i)
    expect(DEFAULT_STYLE.strokeWidth).toBeGreaterThan(0)
  })
})

describe('moveAnnotation', () => {
  it('shifts the origin and leaves relative geometry alone', () => {
    const arrow = createArrow('a1', { x: 10, y: 20 }, { x: 50, y: 60 }, style)

    expect(moveAnnotation(arrow, 5, -10)).toEqual({ ...arrow, x: 15, y: 10 })
  })

  it('does not mutate the input', () => {
    const rect = createRect('r1', { x: 0, y: 0 }, { x: 10, y: 10 }, style)
    const before = structuredClone(rect)

    moveAnnotation(rect, 5, 5)

    expect(rect).toEqual(before)
  })
})

describe('transformAnnotation', () => {
  const at = { x: 7, y: 9 }

  it('resizes a rect by the scale and moves it to the new origin', () => {
    const rect = createRect('r1', { x: 0, y: 0 }, { x: 100, y: 50 }, style)

    expect(transformAnnotation(rect, { ...at, scaleX: 2, scaleY: 0.5 })).toMatchObject({
      x: 7,
      y: 9,
      width: 200,
      height: 25,
    })
  })

  it('normalizes a flipped rect back to a positive size and the same box', () => {
    const rect = createRect('r1', { x: 0, y: 0 }, { x: 100, y: 50 }, style)

    // A horizontal flip leaves the node origin on the right edge of the new box.
    expect(transformAnnotation(rect, { x: 100, y: 0, scaleX: -1, scaleY: 1 })).toMatchObject({
      x: 0,
      y: 0,
      width: 100,
      height: 50,
    })
  })

  it('normalizes a vertically flipped rect the same way', () => {
    const rect = createRect('r1', { x: 0, y: 0 }, { x: 100, y: 50 }, style)

    expect(transformAnnotation(rect, { x: 0, y: 50, scaleX: 1, scaleY: -1 })).toMatchObject({
      x: 0,
      y: 0,
      width: 100,
      height: 50,
    })
  })

  it('does not mutate the input', () => {
    const stroke = createFreehand(
      'f1',
      [
        { x: 0, y: 0 },
        { x: 4, y: 2 },
      ],
      style,
    )
    const before = structuredClone(stroke)

    transformAnnotation(stroke, { x: 1, y: 1, scaleX: 2, scaleY: 2 })

    expect(stroke).toEqual(before)
  })

  it('scales ellipse radii, keeping them positive', () => {
    const ellipse = createEllipse('e1', { x: 0, y: 0 }, { x: 100, y: 40 }, style)

    expect(transformAnnotation(ellipse, { ...at, scaleX: 1.5, scaleY: -2 })).toMatchObject({
      x: 7,
      y: 9,
      radiusX: 75,
      radiusY: 40,
    })
  })

  it('scales arrow and freehand points relative to the origin', () => {
    const arrow = createArrow('a1', { x: 0, y: 0 }, { x: 10, y: 20 }, style)
    const stroke = createFreehand(
      'f1',
      [
        { x: 0, y: 0 },
        { x: 4, y: 2 },
      ],
      style,
    )
    const t = { ...at, scaleX: 3, scaleY: -1 }

    expect(transformAnnotation(arrow, t)).toMatchObject({ x: 7, y: 9, points: [0, 0, 30, -20] })
    expect(transformAnnotation(stroke, t)).toMatchObject({ x: 7, y: 9, points: [0, 0, 12, -2] })
  })

  it('scales text by its vertical scale, so it stays legible and unstretched', () => {
    const text = createText('t1', { x: 0, y: 0 }, 'Hi', style)

    expect(transformAnnotation(text, { ...at, scaleX: 4, scaleY: 2 })).toMatchObject({
      x: 7,
      y: 9,
      fontSize: DEFAULT_FONT_SIZE * 2,
    })
  })

  it('keeps markers round, growing the radius by the larger scale', () => {
    const marker = createMarker('m1', { x: 0, y: 0 }, 1, style)

    expect(transformAnnotation(marker, { ...at, scaleX: 0.5, scaleY: -3 })).toMatchObject({
      x: 7,
      y: 9,
      radius: DEFAULT_MARKER_RADIUS * 3,
    })
  })

  it.each([0, Infinity, NaN])(
    'ignores a degenerate scale (%s), so NaN or zero size never reaches the store',
    (bad) => {
      const rect = createRect('r1', { x: 0, y: 0 }, { x: 10, y: 10 }, style)
      const text = createText('t1', { x: 0, y: 0 }, 'Hi', style)

      expect(transformAnnotation(rect, { x: 5, y: 5, scaleX: bad, scaleY: 1 })).toBe(rect)
      expect(transformAnnotation(text, { x: 5, y: 5, scaleX: 1, scaleY: bad })).toBe(text)
    },
  )

  it('leaves id, kind, and style untouched', () => {
    const rect = createRect('r1', { x: 0, y: 0 }, { x: 10, y: 10 }, style)

    expect(transformAnnotation(rect, { ...at, scaleX: 2, scaleY: 2 })).toMatchObject({
      id: 'r1',
      kind: 'rect',
      ...style,
    })
  })
})

describe('nextMarkerNumber', () => {
  it('starts at 1 when there are no markers', () => {
    const rect = createRect('r1', { x: 0, y: 0 }, { x: 10, y: 10 }, style)

    expect(nextMarkerNumber([])).toBe(1)
    expect(nextMarkerNumber([rect])).toBe(1)
  })

  it('continues after the highest marker, without reusing a deleted number', () => {
    const annotations: Annotation[] = [
      createMarker('m1', { x: 0, y: 0 }, 1, style),
      createMarker('m3', { x: 0, y: 0 }, 3, style),
    ]

    expect(nextMarkerNumber(annotations)).toBe(4)
  })

  it('uses the highest number, not the last one in the list', () => {
    const annotations: Annotation[] = [
      createMarker('m5', { x: 0, y: 0 }, 5, style),
      createMarker('m2', { x: 0, y: 0 }, 2, style),
    ]

    expect(nextMarkerNumber(annotations)).toBe(6)
  })
})
