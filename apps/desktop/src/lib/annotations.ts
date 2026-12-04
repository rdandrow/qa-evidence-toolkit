/**
 * The annotation model: plain, serializable data (no Konva nodes), so stores can hold it
 * and undo/redo and project save/load stay possible.
 *
 * Coordinates are in composite-canvas space (the `canvas` from `computeLayout`), so
 * annotations export at native resolution and can cross the divider between images.
 *
 * Every annotation has an origin (`x`, `y`), and its geometry is stored relative to that
 * origin, matching where the Konva node for it is positioned:
 * - rect, text: origin is the top-left corner
 * - ellipse, marker: origin is the center
 * - arrow, freehand: origin is the first point; `points` are flat [x0, y0, x1, y1, ...]
 * Moving is then a shift of the origin, and resizing is one transform that matches what
 * Konva's Transformer reports (new node position plus scale).
 */

export interface Point {
  x: number
  y: number
}

export interface AnnotationStyle {
  color: string
  strokeWidth: number
}

interface AnnotationBase extends AnnotationStyle {
  id: string
  x: number
  y: number
}

export interface RectAnnotation extends AnnotationBase {
  kind: 'rect'
  width: number
  height: number
}

export interface EllipseAnnotation extends AnnotationBase {
  kind: 'ellipse'
  radiusX: number
  radiusY: number
}

export interface ArrowAnnotation extends AnnotationBase {
  kind: 'arrow'
  /** Tail then head, relative to the origin: [0, 0, dx, dy] on creation. */
  points: [number, number, number, number]
}

export interface FreehandAnnotation extends AnnotationBase {
  kind: 'freehand'
  points: number[]
}

export interface TextAnnotation extends AnnotationBase {
  kind: 'text'
  text: string
  fontSize: number
}

export interface MarkerAnnotation extends AnnotationBase {
  kind: 'marker'
  number: number
  radius: number
}

export type Annotation =
  | RectAnnotation
  | EllipseAnnotation
  | ArrowAnnotation
  | FreehandAnnotation
  | TextAnnotation
  | MarkerAnnotation

export type AnnotationKind = Annotation['kind']

/**
 * The new node position and scale, as Konva's Transformer reports them.
 *
 * Constraints on the Transformer that feeds this (canvas layer, steps 5b and 5c):
 * - Rotation is not modeled, so set `rotateEnabled={false}`.
 * - Text can't be flipped correctly here: a negative scale leaves Konva's node origin on
 *   the text's far edge, and correcting it needs the rendered text size, which only Konva
 *   knows. Set `flipEnabled={false}` for text (markers and ellipses are centered, so a flip
 *   doesn't move them; rects, arrows and freehand handle it here).
 */
export interface AnnotationTransform {
  x: number
  y: number
  scaleX: number
  scaleY: number
}

// Placeholder defaults until the owner picks a palette and sizes (listed in the PR).
export const DEFAULT_STYLE: AnnotationStyle = { color: '#ef4444', strokeWidth: 4 }
export const DEFAULT_FONT_SIZE = 24
export const DEFAULT_MARKER_RADIUS = 16

/** Turns -0 into 0, so scaled geometry compares and serializes cleanly. */
const clean = (n: number): number => n + 0

export function createRect(
  id: string,
  start: Point,
  end: Point,
  style: AnnotationStyle,
): RectAnnotation {
  return {
    id,
    kind: 'rect',
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
    ...style,
  }
}

export function createEllipse(
  id: string,
  start: Point,
  end: Point,
  style: AnnotationStyle,
): EllipseAnnotation {
  return {
    id,
    kind: 'ellipse',
    x: (start.x + end.x) / 2,
    y: (start.y + end.y) / 2,
    radiusX: Math.abs(end.x - start.x) / 2,
    radiusY: Math.abs(end.y - start.y) / 2,
    ...style,
  }
}

export function createArrow(
  id: string,
  start: Point,
  end: Point,
  style: AnnotationStyle,
): ArrowAnnotation {
  return {
    id,
    kind: 'arrow',
    x: start.x,
    y: start.y,
    points: [0, 0, end.x - start.x, end.y - start.y],
    ...style,
  }
}

export function createFreehand(
  id: string,
  points: Point[],
  style: AnnotationStyle,
): FreehandAnnotation {
  const [first] = points
  if (!first) throw new Error('A freehand stroke needs at least one point')
  return {
    id,
    kind: 'freehand',
    x: first.x,
    y: first.y,
    points: points.flatMap((p) => [p.x - first.x, p.y - first.y]),
    ...style,
  }
}

export function createText(
  id: string,
  at: Point,
  text: string,
  style: AnnotationStyle,
): TextAnnotation {
  return { id, kind: 'text', x: at.x, y: at.y, text, fontSize: DEFAULT_FONT_SIZE, ...style }
}

export function createMarker(
  id: string,
  at: Point,
  number: number,
  style: AnnotationStyle,
): MarkerAnnotation {
  return {
    id,
    kind: 'marker',
    x: at.x,
    y: at.y,
    number,
    radius: DEFAULT_MARKER_RADIUS,
    ...style,
  }
}

export function moveAnnotation<T extends Annotation>(annotation: T, dx: number, dy: number): T {
  return { ...annotation, x: annotation.x + dx, y: annotation.y + dy }
}

function scalePoints(points: number[], scaleX: number, scaleY: number): number[] {
  return points.map((v, i) => clean(v * (i % 2 === 0 ? scaleX : scaleY)))
}

export function transformAnnotation<T extends Annotation>(
  annotation: T,
  { x, y, scaleX, scaleY }: AnnotationTransform,
): T {
  // A zero or non-finite scale (a node squashed flat) would store a zero size or NaN.
  if (![scaleX, scaleY].every((s) => Number.isFinite(s) && s !== 0)) return annotation
  // Each branch builds the same kind it was given; TypeScript can't narrow T itself.
  const a: Annotation = annotation
  switch (a.kind) {
    case 'rect': {
      // A negative scale (a flip) leaves the origin on the far edge; normalize the box.
      const width = a.width * scaleX
      const height = a.height * scaleY
      return {
        ...a,
        x: Math.min(x, x + width),
        y: Math.min(y, y + height),
        width: Math.abs(width),
        height: Math.abs(height),
      } as T
    }
    case 'ellipse':
      return {
        ...a,
        x,
        y,
        radiusX: Math.abs(a.radiusX * scaleX),
        radiusY: Math.abs(a.radiusY * scaleY),
      } as T
    case 'arrow':
      return {
        ...a,
        x,
        y,
        points: scalePoints(a.points, scaleX, scaleY) as ArrowAnnotation['points'],
      } as T
    case 'freehand':
      return { ...a, x, y, points: scalePoints(a.points, scaleX, scaleY) } as T
    case 'text':
      return { ...a, x, y, fontSize: Math.abs(a.fontSize * scaleY) } as T
    case 'marker': {
      const scale = Math.max(Math.abs(scaleX), Math.abs(scaleY))
      return { ...a, x, y, radius: a.radius * scale } as T
    }
  }
}

/** The number for a new marker: one past the highest existing one, so deleted numbers aren't reused. */
export function nextMarkerNumber(annotations: readonly Annotation[]): number {
  return annotations.reduce((max, a) => (a.kind === 'marker' ? Math.max(max, a.number) : max), 0) + 1
}
