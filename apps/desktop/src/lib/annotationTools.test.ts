import { describe, expect, it } from 'vitest'
import {
  createMarker,
  createRect,
  DEFAULT_FONT_SIZE,
  DEFAULT_MARKER_RADIUS,
  type AnnotationKind,
  type AnnotationStyle,
  createArrow,
  createEllipse,
  createText,
} from './annotations'
import {
  extendGesture,
  finishGesture,
  limitResize,
  MIN_DRAG,
  clampPoint,
  cursorFor,
  HIT_STROKE,
  hitStrokeWidth,
  MIN_SIZE,
  nearestOption,
  previewGesture,
  startGesture,
  textUnder,
  transformerOptions,
  typesInside,
  type Box,
  type Tool,
} from './annotationTools'

const style: AnnotationStyle = { color: '#123456', strokeWidth: 2 }
const ctx = { id: 'new', style, annotations: [] }

function drag(tool: AnnotationKind, ...points: { x: number; y: number }[]) {
  const [first, ...rest] = points
  let gesture = startGesture(tool, first)!
  for (const p of rest) gesture = extendGesture(gesture, p)
  return gesture
}

describe('startGesture', () => {
  it('starts nothing for the select tool', () => {
    expect(startGesture('select', { x: 1, y: 1 })).toBeNull()
  })

  it('records the start point for a drawing tool', () => {
    expect(startGesture('rect', { x: 1, y: 2 })).toEqual({ tool: 'rect', points: [{ x: 1, y: 2 }] })
  })
})

describe('extendGesture', () => {
  it('keeps only the start and the latest point for shape tools', () => {
    const gesture = drag('rect', { x: 0, y: 0 }, { x: 5, y: 5 }, { x: 9, y: 7 })

    expect(gesture.points).toEqual([
      { x: 0, y: 0 },
      { x: 9, y: 7 },
    ])
  })

  it('keeps every point for freehand', () => {
    const gesture = drag('freehand', { x: 0, y: 0 }, { x: 5, y: 5 }, { x: 9, y: 7 })

    expect(gesture.points).toHaveLength(3)
  })
})

describe('finishGesture', () => {
  it.each(['rect', 'ellipse', 'arrow'] as const)('creates a %s from a drag', (tool) => {
    const annotation = finishGesture(drag(tool, { x: 0, y: 0 }, { x: 40, y: 30 }), ctx)

    expect(annotation).toMatchObject({ id: 'new', kind: tool, ...style })
  })

  it('creates a rect spanning the drag', () => {
    expect(finishGesture(drag('rect', { x: 50, y: 40 }, { x: 10, y: 0 }), ctx)).toMatchObject({
      x: 10,
      y: 0,
      width: 40,
      height: 40,
    })
  })

  it.each(['rect', 'ellipse', 'arrow', 'freehand'] as const)(
    'ignores a %s gesture that never became a drag',
    (tool) => {
      const almost = MIN_DRAG - 1

      expect(finishGesture(drag(tool, { x: 10, y: 10 }), ctx)).toBeNull()
      expect(finishGesture(drag(tool, { x: 10, y: 10 }, { x: 10 + almost, y: 10 }), ctx)).toBeNull()
    },
  )

  it('measures the minimum drag on screen, so a shaky click on a scaled-down canvas is ignored', () => {
    // At display scale 0.25, MIN_DRAG screen px is MIN_DRAG * 4 canvas px.
    const quarter = { ...ctx, scale: 0.25 }
    const short = drag('rect', { x: 0, y: 0 }, { x: MIN_DRAG * 4 - 1, y: 0 })
    const enough = drag('rect', { x: 0, y: 0 }, { x: MIN_DRAG * 4, y: 0 })

    expect(finishGesture(short, quarter)).toBeNull()
    expect(finishGesture(enough, quarter)).not.toBeNull()
  })

  it('creates a shape once the drag reaches the minimum in either direction', () => {
    expect(finishGesture(drag('arrow', { x: 0, y: 0 }, { x: 0, y: MIN_DRAG }), ctx)).not.toBeNull()
  })

  it('creates a freehand stroke from every point once it spans the minimum', () => {
    const stroke = finishGesture(drag('freehand', { x: 0, y: 0 }, { x: 2, y: 3 }, { x: 8, y: 1 }), ctx)

    expect(stroke).toMatchObject({ kind: 'freehand', x: 0, y: 0, points: [0, 0, 2, 3, 8, 1] })
  })

  it('places a marker at the click point with the next free number', () => {
    const annotations = [createMarker('m1', { x: 0, y: 0 }, 1, style)]

    expect(finishGesture(drag('marker', { x: 30, y: 20 }), { ...ctx, annotations })).toMatchObject({
      kind: 'marker',
      x: 30,
      y: 20,
      number: 2,
    })
  })

  it('places a marker at the press point even if the pointer moved', () => {
    expect(finishGesture(drag('marker', { x: 30, y: 20 }, { x: 90, y: 90 }), ctx)).toMatchObject({
      x: 30,
      y: 20,
    })
  })

  it('creates text only when text is supplied', () => {
    const click = drag('text', { x: 5, y: 6 })

    expect(finishGesture(click, ctx)).toBeNull()
    expect(finishGesture(click, { ...ctx, text: '' })).toBeNull()
    expect(finishGesture(click, { ...ctx, text: 'Typo' })).toMatchObject({
      kind: 'text',
      x: 5,
      y: 6,
      text: 'Typo',
    })
  })
})

describe('sizes chosen on screen, stored at canvas resolution', () => {
  // At a display scale of 0.5, one screen pixel is two canvas pixels.
  const half = { ...ctx, scale: 0.5 }

  it('stores the stroke width so it looks as chosen at the current display scale', () => {
    expect(finishGesture(drag('rect', { x: 0, y: 0 }, { x: 40, y: 30 }), half)).toMatchObject({
      color: style.color,
      strokeWidth: style.strokeWidth * 2,
    })
  })

  it('sizes markers and text for the screen the same way', () => {
    expect(finishGesture(drag('marker', { x: 0, y: 0 }), half)).toMatchObject({
      radius: DEFAULT_MARKER_RADIUS * 2,
      strokeWidth: style.strokeWidth * 2,
    })
    expect(finishGesture(drag('text', { x: 0, y: 0 }), { ...half, text: 'Hi' })).toMatchObject({
      fontSize: DEFAULT_FONT_SIZE * 2,
    })
  })

  it('previews at the size the shape will be created at', () => {
    expect(previewGesture(drag('arrow', { x: 0, y: 0 }, { x: 9, y: 9 }), style, 0.5)).toMatchObject({
      strokeWidth: style.strokeWidth * 2,
    })
  })

  it('keeps the chosen sizes at full size (scale 1, the default)', () => {
    expect(finishGesture(drag('marker', { x: 0, y: 0 }), ctx)).toMatchObject({
      radius: DEFAULT_MARKER_RADIUS,
      strokeWidth: style.strokeWidth,
    })
  })
})

describe('typesInside', () => {
  it('is true for the text tool on a shape with an inside', () => {
    expect(typesInside('text', 'rect')).toBe(true)
    expect(typesInside('text', 'ellipse')).toBe(true)
  })

  it.each<AnnotationKind>(['text', 'arrow', 'freehand', 'marker'])('is false on a %s, which is only grabbed', (kind) => {
    expect(typesInside('text', kind)).toBe(false)
  })

  it.each<Tool>(['select', 'rect', 'ellipse', 'arrow', 'freehand', 'marker'])('is false with the %s tool', (tool) => {
    expect(typesInside(tool, 'rect')).toBe(false)
  })
})

describe('textUnder', () => {
  const at = { x: 0, y: 0 }
  const to = { x: 50, y: 50 }
  const label = createText('label', at, 'Note', style)
  const box = createRect('box', at, to, style)
  const ring = createEllipse('ring', at, to, style)
  const arrow = createArrow('arrow', at, to, style)

  it('is the text on top', () => {
    expect(textUnder(['box', 'label'], [box, label])).toBe('label')
  })

  it('is the text that rectangles and ellipses were drawn around, whatever order the ids come in', () => {
    expect(textUnder(['label', 'box', 'ring'], [label, box, ring])).toBe('label')
    expect(textUnder(['ring', 'box', 'label'], [label, box, ring])).toBe('label')
  })

  it('is the topmost of two texts', () => {
    const upper = createText('upper', at, 'Over', style)
    expect(textUnder(['label', 'upper', 'box'], [label, upper, box])).toBe('upper')
  })

  it('is null when something without an inside covers the text', () => {
    expect(textUnder(['label', 'arrow'], [label, arrow])).toBeNull()
  })

  it('is null when there is no text under the pointer', () => {
    expect(textUnder(['box'], [label, box])).toBeNull()
    expect(textUnder([], [label, box])).toBeNull()
  })
})

describe('cursorFor', () => {
  it('shows a move cursor over an annotation, with any tool', () => {
    expect(cursorFor('select', 'rect')).toBe('move')
    expect(cursorFor('rect', 'rect')).toBe('move')
    expect(cursorFor('text', 'text')).toBe('move')
  })

  it('shows a crosshair over empty canvas with a drawing tool', () => {
    expect(cursorFor('arrow', null)).toBe('crosshair')
  })

  it('shows a text cursor where a click with the text tool starts typing: empty canvas or inside a shape', () => {
    expect(cursorFor('text', null)).toBe('text')
    expect(cursorFor('text', 'rect')).toBe('text')
    expect(cursorFor('text', 'ellipse')).toBe('text')
  })

  it('shows the default cursor over empty canvas with the select tool', () => {
    expect(cursorFor('select', null)).toBe('default')
  })

  it('keeps the crosshair while drawing, even across an existing annotation', () => {
    expect(cursorFor('rect', 'rect', 'drawing')).toBe('crosshair')
  })

  it('shows the move cursor while a shape is dragged, with the text tool too', () => {
    expect(cursorFor('text', 'rect', 'moving')).toBe('move')
    // The pointer can run ahead of the shape, off it.
    expect(cursorFor('arrow', null, 'moving')).toBe('move')
  })
})

describe('hitStrokeWidth', () => {
  it('is at least HIT_STROKE screen px, so thin lines are easy to grab', () => {
    expect(hitStrokeWidth(2, 1)).toBe(HIT_STROKE)
    expect(hitStrokeWidth(2, 0.25)).toBe(HIT_STROKE * 4)
  })

  it('is never narrower than the stroke itself, so its whole visible width is hit', () => {
    expect(hitStrokeWidth(80, 0.25)).toBe(80)
  })
})

describe('clampPoint', () => {
  const canvas = { width: 200, height: 100 }

  it('keeps a point inside the canvas as it is', () => {
    expect(clampPoint({ x: 50, y: 60 }, canvas)).toEqual({ x: 50, y: 60 })
  })

  it('pulls a point past an edge back onto it', () => {
    expect(clampPoint({ x: -5, y: 140 }, canvas)).toEqual({ x: 0, y: 100 })
    expect(clampPoint({ x: 260, y: -1 }, canvas)).toEqual({ x: 200, y: 0 })
  })
})

describe('nearestOption', () => {
  it('picks the closest option, so a resized view still shows a valid choice', () => {
    expect(nearestOption(4.4, [2, 4, 6, 8])).toBe(4)
    expect(nearestOption(5.1, [2, 4, 6, 8])).toBe(6)
    expect(nearestOption(0.3, [2, 4, 6, 8])).toBe(2)
    expect(nearestOption(40, [2, 4, 6, 8])).toBe(8)
  })
})

describe('previewGesture', () => {
  it('previews drag shapes while drawing, even below the minimum drag', () => {
    expect(previewGesture(drag('ellipse', { x: 0, y: 0 }, { x: 2, y: 2 }), style)).toMatchObject({
      kind: 'ellipse',
      radiusX: 1,
      radiusY: 1,
    })
  })

  it('has nothing to preview for click tools', () => {
    expect(previewGesture(drag('marker', { x: 0, y: 0 }), style)).toBeNull()
    expect(previewGesture(drag('text', { x: 0, y: 0 }), style)).toBeNull()
  })
})

describe('transformerOptions', () => {
  const kinds: AnnotationKind[] = ['rect', 'ellipse', 'arrow', 'freehand', 'text', 'marker']

  it.each(kinds)('never allows rotation (%s)', (kind) => {
    expect(transformerOptions(kind).rotateEnabled).toBe(false)
  })

  it.each(kinds)('sizes the handles to the shape without its stroke (%s)', (kind) => {
    // A resize scales the geometry but not the stroke width, so the box must exclude the
    // stroke or the reported scale over- or under-shoots the geometry.
    expect(transformerOptions(kind).ignoreStroke).toBe(true)
  })

  it('does not let text be flipped', () => {
    expect(transformerOptions('text').flipEnabled).toBe(false)
    expect(transformerOptions('rect').flipEnabled).toBe(true)
  })

  it('keeps markers and text in proportion, with corner handles only', () => {
    for (const kind of ['marker', 'text'] as const) {
      expect(transformerOptions(kind)).toMatchObject({
        keepRatio: true,
        enabledAnchors: ['top-left', 'top-right', 'bottom-left', 'bottom-right'],
      })
    }
  })

  it('lets shapes stretch freely on every side', () => {
    expect(transformerOptions('rect').keepRatio).toBe(false)
    expect(transformerOptions('rect').enabledAnchors).toHaveLength(8)
  })
})

describe('limitResize', () => {
  const box = (width: number, height: number): Box => ({ x: 0, y: 0, width, height, rotation: 0 })

  it('accepts a resize that stays above the minimum size', () => {
    const next = box(50, 50)

    expect(limitResize(box(100, 100), next)).toBe(next)
  })

  it('rejects a resize that shrinks a side below the minimum', () => {
    const old = box(100, 100)

    expect(limitResize(old, box(MIN_SIZE - 1, 100))).toBe(old)
    expect(limitResize(old, box(100, -(MIN_SIZE - 1)))).toBe(old)
  })

  it('still lets a thin shape (a horizontal arrow) be resized along its length', () => {
    const next = box(200, 2)

    expect(limitResize(box(100, 2), next)).toBe(next)
  })
})

describe('the shapes these create stay plain data', () => {
  it('round-trips through JSON', () => {
    const rect = finishGesture(drag('rect', { x: 0, y: 0 }, { x: 10, y: 10 }), ctx)

    expect(JSON.parse(JSON.stringify(rect))).toEqual(rect)
    expect(rect).toEqual(createRect('new', { x: 0, y: 0 }, { x: 10, y: 10 }, style))
  })
})
