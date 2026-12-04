/**
 * Pointer gestures for the annotation tools, and the Transformer (resize handle) settings
 * per annotation kind. Pure logic, so the Konva layer that calls it stays thin.
 *
 * A gesture is the pointer's path from press to release: `points[0]` is where it was
 * pressed, and the last point is where it is now.
 */
import {
  createArrow,
  createEllipse,
  createFreehand,
  createMarker,
  createRect,
  createText,
  nextMarkerNumber,
  type Annotation,
  type AnnotationKind,
  type AnnotationStyle,
  type Point,
} from './annotations'

export type Tool = 'select' | AnnotationKind

export interface Gesture {
  tool: AnnotationKind
  points: Point[]
}

/** A press that moves less than this far, in canvas px, is a click, not a drag. */
export const MIN_DRAG = 4

/** The smallest a resize may shrink a side to, in canvas px. */
export const MIN_SIZE = 4

export function startGesture(tool: Tool, at: Point): Gesture | null {
  return tool === 'select' ? null : { tool, points: [at] }
}

export function extendGesture(gesture: Gesture, at: Point): Gesture {
  const points =
    gesture.tool === 'freehand' ? [...gesture.points, at] : [gesture.points[0], at]
  return { ...gesture, points }
}

function spansMinDrag(points: Point[]): boolean {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const width = Math.max(...xs) - Math.min(...xs)
  const height = Math.max(...ys) - Math.min(...ys)
  return Math.max(width, height) >= MIN_DRAG
}

function dragShape(gesture: Gesture, id: string, style: AnnotationStyle): Annotation | null {
  const start = gesture.points[0]
  const end = gesture.points.at(-1)!
  switch (gesture.tool) {
    case 'rect':
      return createRect(id, start, end, style)
    case 'ellipse':
      return createEllipse(id, start, end, style)
    case 'arrow':
      return createArrow(id, start, end, style)
    case 'freehand':
      return createFreehand(id, gesture.points, style)
    default:
      return null
  }
}

/** The shape to draw while the pointer is still down (marker and text have none). */
export function previewGesture(gesture: Gesture, style: AnnotationStyle): Annotation | null {
  return dragShape(gesture, 'preview', style)
}

export interface FinishContext {
  id: string
  style: AnnotationStyle
  /** The annotations already on the canvas, for marker numbering. */
  annotations: readonly Annotation[]
  /** The text for a text annotation; text is created only when this is non-empty. */
  text?: string
}

/**
 * The annotation a finished gesture creates, or null when it creates none: a drag tool
 * that never moved MIN_DRAG (a stray click), or text with no text yet.
 */
export function finishGesture(gesture: Gesture, ctx: FinishContext): Annotation | null {
  const start = gesture.points[0]
  switch (gesture.tool) {
    case 'marker':
      return createMarker(ctx.id, start, nextMarkerNumber(ctx.annotations), ctx.style)
    case 'text':
      return ctx.text ? createText(ctx.id, start, ctx.text, ctx.style) : null
    default:
      return spansMinDrag(gesture.points) ? dragShape(gesture, ctx.id, ctx.style) : null
  }
}

const CORNER_ANCHORS = ['top-left', 'top-right', 'bottom-left', 'bottom-right']
const ALL_ANCHORS = [
  ...CORNER_ANCHORS,
  'top-center',
  'middle-left',
  'middle-right',
  'bottom-center',
]

export interface TransformerOptions {
  rotateEnabled: boolean
  flipEnabled: boolean
  keepRatio: boolean
  enabledAnchors: string[]
  ignoreStroke: boolean
}

/**
 * Konva Transformer settings for a selected annotation. Rotation isn't modeled, and text
 * can't be flipped correctly (see `AnnotationTransform` in `annotations.ts`). Markers stay
 * round and text keeps its proportions, so both resize from the corners only.
 */
export function transformerOptions(kind: AnnotationKind): TransformerOptions {
  const proportional = kind === 'marker' || kind === 'text'
  return {
    rotateEnabled: false,
    flipEnabled: kind !== 'text',
    keepRatio: proportional,
    enabledAnchors: proportional ? CORNER_ANCHORS : ALL_ANCHORS,
    // Strokes don't scale with the shape (strokeScaleEnabled: false), so size the handles
    // to the stroke-free geometry; the reported scale then applies to the model exactly.
    ignoreStroke: true,
  }
}

/** Konva's Transformer box (its `Box` type), kept here so `src/lib` needs no Konva import. */
export interface Box {
  x: number
  y: number
  width: number
  height: number
  rotation: number
}

/**
 * A Transformer `boundBoxFunc`: rejects a resize that shrinks a side below MIN_SIZE. A
 * side that is already thinner (a horizontal arrow's height) may stay that way, so thin
 * shapes can still be resized along their length.
 */
export function limitResize(oldBox: Box, newBox: Box): Box {
  const shrinksBelow = (next: number, old: number) =>
    Math.abs(next) < MIN_SIZE && Math.abs(next) < Math.abs(old)
  return shrinksBelow(newBox.width, oldBox.width) || shrinksBelow(newBox.height, oldBox.height)
    ? oldBox
    : newBox
}
