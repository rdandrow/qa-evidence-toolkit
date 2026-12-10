/**
 * Keeping annotations on the image they were drawn on when the layout changes.
 *
 * Annotations are stored in whole-canvas coordinates. When an image is replaced or cleared,
 * or the normalization mode changes, the layout moves and resizes the images. Each
 * annotation belongs to the image, or the empty panel, it overlaps most (or, touching none, the nearest
 * one). What's drawn on an empty panel stays there when its image arrives.
 * Annotations on an image that's still there move and scale with it; those on an image that
 * was replaced, cleared or removed are dropped. So a layout-only change (a mode switch) never drops anything.
 */
import { moveAnnotation, transformAnnotation, type Annotation } from './annotations'
import type { NormalizationMode, PlacedImage } from './layout'
import { layoutSlots, SLOT_IDS, type SlotId, type Slots } from './slots'

/** One slot's image, or its empty panel, and where the layout draws it on the canvas. */
export interface Placement {
  /**
   * Identifies the image (its data URL): the same picture loaded again counts as unchanged.
   * Null for an empty panel.
   */
  image: string | null
  rect: PlacedImage
}

/** Every slot on the page. */
export type Placements = Partial<Record<SlotId, Placement>>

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

/**
 * Every slot and where the layout draws it, or null while no image is loaded. The
 * labels matter only through the band they reserve above the images.
 */
export function placementsFor(
  slots: Slots,
  mode: NormalizationMode,
  labels: Partial<Record<SlotId, string>> = {},
): Placements | null {
  const laidOut = layoutSlots(slots, mode, labels)
  if (!laidOut) return null
  const placements: Placements = {}
  laidOut.ids.forEach((id, i) => {
    placements[id] = {
      image: slots[id]?.dataUrl ?? null,
      rect: laidOut.layout.images[i] ?? laidOut.layout.cells[i],
    }
  })
  return placements
}

/** Overlap along one axis; a zero-length extent (a point, a straight line) counts as 1 if inside. */
function axisOverlap(start: number, end: number, rectStart: number, rectEnd: number): number {
  if (end === start) return start >= rectStart && start <= rectEnd ? 1 : 0
  return Math.max(0, Math.min(end, rectEnd) - Math.max(start, rectStart))
}

function overlap(rect: PlacedImage, b: Bounds): number {
  return (
    axisOverlap(b.x, b.x + b.width, rect.x, rect.x + rect.width) *
    axisOverlap(b.y, b.y + b.height, rect.y, rect.y + rect.height)
  )
}

function centerDistance(rect: PlacedImage, b: Bounds): number {
  const dx = rect.x + rect.width / 2 - (b.x + b.width / 2)
  const dy = rect.y + rect.height / 2 - (b.y + b.height / 2)
  return Math.hypot(dx, dy)
}

/**
 * Whether some of an annotation is drawn over an empty panel, or above or below it: an export
 * cuts those whole columns out. (Text counts by where it starts, as its size is unknown.)
 */
export function onEmptyPanel(a: Annotation, placements: Placements): boolean {
  const { x, width } = annotationBounds(a)
  return Object.values(placements).some(
    ({ image, rect }) => image === null && axisOverlap(x, x + width, rect.x, rect.x + rect.width) > 0,
  )
}

/** The slot an annotation belongs to: the one it overlaps most, else the nearest. */
function owner(from: Placements, b: Bounds): SlotId | null {
  let best: { id: SlotId; overlap: number; distance: number } | null = null
  for (const id of SLOT_IDS) {
    const placement = from[id]
    if (!placement) continue
    const candidate = { id, overlap: overlap(placement.rect, b), distance: centerDistance(placement.rect, b) }
    const better =
      !best ||
      candidate.overlap > best.overlap ||
      (candidate.overlap === best.overlap && candidate.distance < best.distance)
    if (better) best = candidate
  }
  return best?.id ?? null
}

/** Whether what was drawn on `before` can stay: the same image, or a panel, now filled or not. */
function keepsItsMarkup(before: Placement, after: Placement | undefined): after is Placement {
  return after !== undefined && (before.image === null || before.image === after.image)
}

/** Whether everything in `from` is still in `to`, drawn in the same place. */
function nothingMoved(from: Placements, to: Placements): boolean {
  return SLOT_IDS.every((id) => {
    const before = from[id]
    const after = to[id]
    if (!before) return true
    return (
      keepsItsMarkup(before, after) &&
      before.rect.x === after.rect.x &&
      before.rect.y === after.rect.y &&
      before.rect.width === after.rect.width &&
      before.rect.height === after.rect.height
    )
  })
}

/**
 * Moves and scales an annotation from one drawn image rect to another. A stroke, a marker
 * and text have one size, so a stretch scales them by the geometric mean of both scales:
 * stretching back then gives exactly the size they had.
 */
function remap(a: Annotation, from: PlacedImage, to: PlacedImage): Annotation {
  const scaleX = to.width / from.width
  const scaleY = to.height / from.height
  const even = Math.sqrt(scaleX * scaleY)
  const oneSize = a.kind === 'marker' || a.kind === 'text'
  const moved = transformAnnotation(a, {
    x: to.x + (a.x - from.x) * scaleX,
    y: to.y + (a.y - from.y) * scaleY,
    scaleX: oneSize ? even : scaleX,
    scaleY: oneSize ? even : scaleY,
  })
  return { ...moved, strokeWidth: a.strokeWidth * even }
}

/**
 * Brings back an annotation the move pushed past the canvas's top or left edge. That
 * happens to one drawn above the images, in the label band, when the band goes: moved up
 * with its image it would be off the canvas, where it can't be seen, selected or deleted.
 */
function ontoCanvas(a: Annotation): Annotation {
  const { x, y } = annotationBounds(a)
  return x < 0 || y < 0 ? moveAnnotation(a, Math.max(0, -x), Math.max(0, -y)) : a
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
  if (nothingMoved(from, to)) return annotations
  return annotations.flatMap((a) => {
    const slot = owner(from, annotationBounds(a))
    const before = slot && from[slot]
    const after = slot && to[slot]
    if (!before || !after || !keepsItsMarkup(before, after)) return []
    return [ontoCanvas(remap(a, before.rect, after.rect))]
  })
}
