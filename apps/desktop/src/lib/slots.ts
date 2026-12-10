import type { Point } from './annotations'
import type { LoadedImage } from './image'
import { computeLayout, type LayoutResult, type NormalizationMode } from './layout'

/** Every slot there can be, in the order they're shown: at most four images (owner's choice). */
export const SLOT_IDS = ['A', 'B', 'C', 'D'] as const
export type SlotId = (typeof SLOT_IDS)[number]

/** The slots a comparison always has. The others can be added and removed. */
const FIXED_SLOTS: readonly SlotId[] = ['A', 'B']

/** What an empty slot says, in its card and in its panel on the canvas. */
export const EMPTY_SLOT_PROMPT = 'Paste, drop, or choose a screenshot'

export function isRemovable(slot: SlotId): boolean {
  return !FIXED_SLOTS.includes(slot)
}

/** The slots on the page: one that's there but empty holds null, one that isn't has no entry. */
export type Slots = Partial<Record<SlotId, LoadedImage | null>>

/** The slots on the page, in the order they're shown (never the order they were added in). */
export function slotIds(slots: Slots): SlotId[] {
  return SLOT_IDS.filter((id) => slots[id] !== undefined)
}

/** Only the slots that hold an image. */
export function loadedSlots(slots: Slots): Slots {
  return Object.fromEntries(slotIds(slots).flatMap((id) => (slots[id] ? [[id, slots[id]]] : [])))
}

export interface SlotLayout {
  /** The slot behind each entry of the layout's `cells`, `images` and label areas. */
  ids: SlotId[]
  layout: LayoutResult
}

/** The layout of the slots on the page, or null while none of them holds an image. */
export function layoutSlots(
  slots: Slots,
  mode: NormalizationMode,
  labels: Partial<Record<SlotId, string>> = {},
): SlotLayout | null {
  const ids = slotIds(slots)
  if (!ids.some((id) => slots[id])) return null
  return {
    ids,
    layout: computeLayout(
      ids.map((id) => slots[id] ?? null),
      mode,
      { labels: ids.map((id) => labels[id] ?? '') },
    ),
  }
}

/** The slot whose empty panel is at a canvas point, if any. */
export function emptySlotAt({ ids, layout }: SlotLayout, { x, y }: Point): SlotId | null {
  const index = layout.cells.findIndex(
    (cell, i) =>
      layout.images[i] === null &&
      x >= cell.x &&
      x < cell.x + cell.width &&
      y >= cell.y &&
      y < cell.y + cell.height,
  )
  return ids[index] ?? null
}

/** Whether every image on the page is decoded, so the canvas shows them all. False with none. */
export function everyImageDecoded(slots: Slots, decoded: Record<SlotId, HTMLImageElement | null>): boolean {
  const loaded = slotIds(loadedSlots(slots))
  return loaded.length > 0 && loaded.every((id) => decoded[id] !== null)
}
