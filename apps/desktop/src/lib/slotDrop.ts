import type { SlotId } from './slots'

/** What a slot needs of a drop. Files opened from the desktop app's menu come as this too. */
export interface DroppedFiles {
  files: ArrayLike<File> & Iterable<File>
}

/**
 * Hands files dropped on a slot's empty panel on the canvas to the slot's card, which does
 * the loading and shows any error.
 */
const takers = new Map<SlotId, (data: DroppedFiles) => void>()

/** Called by a slot's card while it's on the page. Returns a function that stops it. */
export function takeDrops(slot: SlotId, take: (data: DroppedFiles) => void): () => void {
  takers.set(slot, take)
  return () => {
    if (takers.get(slot) === take) takers.delete(slot)
  }
}

export function dropOnSlot(slot: SlotId, data: DroppedFiles) {
  takers.get(slot)?.(data)
}
