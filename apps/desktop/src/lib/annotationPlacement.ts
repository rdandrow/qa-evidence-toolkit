/**
 * Keeping annotations on the image they were drawn on when the layout changes.
 *
 * Annotations are stored in whole-canvas coordinates. When an image is replaced or cleared,
 * or the normalization mode changes, the layout moves and resizes the images. Each
 * annotation is assigned to the image that fully contains it. Annotations on an image
 * that's still there move and scale with it; those on a replaced image, or crossing the
 * divider, are dropped.
 */
import { transformAnnotation, type Annotation } from './annotations'
import { computeLayout, type NormalizationMode, type PlacedImage } from './layout'
import type { LoadedImage } from './image'

type Slot = 'A' | 'B'
const SLOTS: Slot[] = ['A', 'B']

/** One image and where the layout draws it on the canvas. */
export interface Placement {
  /** Identifies the image (its data URL): the same picture loaded again counts as unchanged. */
  image: string
  rect: PlacedImage
}

export type Placements = Record<Slot, Placement>

interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

function pointBounds(x: number, y: number, points: readonly number[]): Bounds {
  const xs = points.filter((_, i) => i % 2 === 0).map((dx) => x + dx)
  const ys = points.filter((_, i) => i % 2 === 1).map((dy) => y + dy)
  const left = Math.min(...xs)
  const top = Math.min(...ys)
  return { x: left, y: top, width: Math.max(...xs) - left, height: Math.max(...ys) - top }
}

/** An annotation's extent in canvas coordinates (text: its origin, as its size is unknown). */
export function annotationBounds(a: Annotation): Bounds {
  switch (a.kind) {
    case 'rect':
      return { x: a.x, y: a.y, width: a.width, height: a.height }
    case 'ellipse':
      return { x: a.x - a.radiusX, y: a.y - a.radiusY, width: a.radiusX * 2, height: a.radiusY * 2 }
    case 'marker':
      return { x: a.x - a.radius, y: a.y - a.radius, width: a.radius * 2, height: a.radius * 2 }
    case 'arrow':
    case 'freehand':
      return pointBounds(a.x, a.y, a.points)
    case 'text':
      return { x: a.x, y: a.y, width: 0, height: 0 }
  }
}

/** The images and where the layout draws them, or null until both are loaded. */
export function placementsFor(
  slots: Record<Slot, LoadedImage | null>,
  mode: NormalizationMode,
): Placements | null {
  const { A, B } = slots
  if (!A || !B) return null
  const layout = computeLayout(A, B, mode)
  return {
    A: { image: A.dataUrl, rect: layout.a },
    B: { image: B.dataUrl, rect: layout.b },
  }
}

function contains(rect: PlacedImage, b: Bounds): boolean {
  return (
    b.x >= rect.x &&
    b.y >= rect.y &&
    b.x + b.width <= rect.x + rect.width &&
    b.y + b.height <= rect.y + rect.height
  )
}

function samePlacements(a: Placements, b: Placements): boolean {
  return SLOTS.every(
    (slot) =>
      a[slot].image === b[slot].image &&
      a[slot].rect.x === b[slot].rect.x &&
      a[slot].rect.y === b[slot].rect.y &&
      a[slot].rect.width === b[slot].rect.width &&
      a[slot].rect.height === b[slot].rect.height,
  )
}

/** Moves and scales an annotation from one drawn image rect to another. */
function remap(a: Annotation, from: PlacedImage, to: PlacedImage): Annotation {
  const scaleX = to.width / from.width
  const scaleY = to.height / from.height
  const moved = transformAnnotation(a, {
    x: to.x + (a.x - from.x) * scaleX,
    y: to.y + (a.y - from.y) * scaleY,
    scaleX,
    scaleY,
  })
  return { ...moved, strokeWidth: a.strokeWidth * Math.min(scaleX, scaleY) }
}

/**
 * The annotations to keep after the layout changes from `from` (what they were drawn on)
 * to `to`. Returns the same array when nothing moved or changed.
 */
export function reconcileAnnotations(
  annotations: Annotation[],
  from: Placements,
  to: Placements,
): Annotation[] {
  if (samePlacements(from, to)) return annotations
  return annotations.flatMap((a) => {
    const bounds = annotationBounds(a)
    const slot = SLOTS.find((s) => contains(from[s].rect, bounds))
    if (!slot || from[slot].image !== to[slot].image) return []
    return [remap(a, from[slot].rect, to[slot].rect)]
  })
}
