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
  DEFAULT_FONT_SIZE,
  DEFAULT_MARKER_RADIUS,
  nextMarkerNumber,
  type Annotation,
  type AnnotationKind,
  type AnnotationStyle,
  type Point,
} from './annotations'

/** The Konva name of every annotation's node, to find them by. */
export const ANNOTATION_NAME = 'annotation'

export type Tool = 'select' | AnnotationKind

export interface Gesture {
  tool: AnnotationKind
  points: Point[]
}

/** A press that moves less than this far, in screen px, is a click, not a drag. */
export const MIN_DRAG = 4

/**
 * The smallest a resize may shrink a side to. In screen px: Konva's `boundBoxFunc` works
 * in absolute (display-scaled) coordinates.
 */
export const MIN_SIZE = 4

/** The minimum width of the area that picks up a press on a line, in screen px. */
export const HIT_STROKE = 12

export function startGesture(tool: Tool, at: Point): Gesture | null {
  return tool === 'select' ? null : { tool, points: [at] }
}

export function extendGesture(gesture: Gesture, at: Point): Gesture {
  const points =
    gesture.tool === 'freehand' ? [...gesture.points, at] : [gesture.points[0], at]
  return { ...gesture, points }
}

function spansMinDrag(points: Point[], minDrag: number): boolean {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const width = Math.max(...xs) - Math.min(...xs)
  const height = Math.max(...ys) - Math.min(...ys)
  return Math.max(width, height) >= minDrag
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

/**
 * A style chosen on screen, in canvas pixels. At display scale `scale` (screen px per
 * canvas px), a stroke that should look `w` px wide is `w / scale` canvas px. Everything
 * then scales with the image, so the export matches the screen.
 */
function forScreen(style: AnnotationStyle, scale: number): AnnotationStyle {
  return { ...style, strokeWidth: style.strokeWidth / scale }
}

/** The shape to draw while the pointer is still down (marker and text have none). */
export function previewGesture(
  gesture: Gesture,
  style: AnnotationStyle,
  scale = 1,
): Annotation | null {
  return dragShape(gesture, 'preview', forScreen(style, scale))
}

export interface FinishContext {
  id: string
  style: AnnotationStyle
  /** The annotations already on the canvas, for marker numbering. */
  annotations: readonly Annotation[]
  /** The text for a text annotation; text is created only when this is non-empty. */
  text?: string
  /** The display scale (screen px per canvas px, default 1); sizes are chosen on screen. */
  scale?: number
}

/**
 * The annotation a finished gesture creates, or null when it creates none: a drag tool
 * that never moved MIN_DRAG (a stray click), or text with no text yet.
 */
export function finishGesture(gesture: Gesture, ctx: FinishContext): Annotation | null {
  const start = gesture.points[0]
  const scale = ctx.scale ?? 1
  const style = forScreen(ctx.style, scale)
  switch (gesture.tool) {
    case 'marker': {
      const marker = createMarker(ctx.id, start, nextMarkerNumber(ctx.annotations), style)
      return { ...marker, radius: DEFAULT_MARKER_RADIUS / scale }
    }
    case 'text':
      return ctx.text
        ? { ...createText(ctx.id, start, ctx.text, style), fontSize: DEFAULT_FONT_SIZE / scale }
        : null
    default:
      // Gesture points are in canvas px; MIN_DRAG is in screen px.
      return spansMinDrag(gesture.points, MIN_DRAG / scale) ? dragShape(gesture, ctx.id, style) : null
  }
}

/**
 * Whether a click on an annotation of kind `over` starts new text inside it rather than only
 * selecting it: the text tool on a rectangle or an ellipse. A drag still moves the shape.
 */
export function typesInside(tool: Tool, over: AnnotationKind | null): boolean {
  return tool === 'text' && over !== null && hasInside(over)
}

/** Shapes drawn as an outline, with room inside for text or for what they were drawn around. */
function hasInside(kind: AnnotationKind): boolean {
  return kind === 'rect' || kind === 'ellipse'
}

/**
 * The text at a point, given the ids of every annotation there (in any order): the topmost
 * one, looking through rectangles and ellipses, since text is often boxed after it's typed.
 * Null when there's none, or when something else covers it.
 */
export function textUnder(ids: readonly string[], annotations: readonly Annotation[]): string | null {
  // The last annotation is drawn on top.
  const top = annotations.findLast((a) => ids.includes(a.id) && !hasInside(a.kind))
  return top?.kind === 'text' ? top.id : null
}

/** The kind of the annotation with this id, or null when there's none. */
export function kindOf(id: string | null, annotations: readonly Annotation[]): AnnotationKind | null {
  return annotations.find((a) => a.id === id)?.kind ?? null
}

/**
 * The canvas cursor, for the kind of annotation under the pointer (null for none) and the
 * drag in progress, if any. A move cursor over an annotation (pressing grabs it, with any
 * tool) and while one is dragged, a text cursor where a click would start typing, a crosshair
 * where another drawing tool would draw (and throughout a drawing), and the default arrow
 * otherwise.
 */
export function cursorFor(
  tool: Tool,
  over: AnnotationKind | null,
  dragging: 'drawing' | 'moving' | null = null,
): 'move' | 'crosshair' | 'text' | 'default' {
  if (dragging) return dragging === 'drawing' ? 'crosshair' : 'move'
  if (typesInside(tool, over)) return 'text'
  if (over) return 'move'
  if (tool === 'select') return 'default'
  return tool === 'text' ? 'text' : 'crosshair'
}

/**
 * The hit width for a line (`hitStrokeWidth`, in canvas px): at least HIT_STROKE on screen,
 * so thin lines are easy to grab, and never narrower than the stroke itself.
 */
export function hitStrokeWidth(strokeWidth: number, scale: number): number {
  return Math.max(strokeWidth, HIT_STROKE / scale)
}

/** A point pulled onto the canvas, for a drag that has left it. */
export function clampPoint(point: Point, canvas: { width: number; height: number }): Point {
  return {
    x: Math.min(Math.max(point.x, 0), canvas.width),
    y: Math.min(Math.max(point.y, 0), canvas.height),
  }
}

/** The option closest to `value`, e.g. to show a scaled stroke width in a fixed list. */
export function nearestOption(value: number, options: readonly number[]): number {
  return options.reduce((best, option) =>
    Math.abs(option - value) < Math.abs(best - value) ? option : best,
  )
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
    // A resize scales the geometry, not the stroke width (transformAnnotation), so size the
    // handles to the stroke-free geometry; the reported scale then applies exactly.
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
