import { create } from 'zustand'
import type { LoadedImage } from '../lib/image'
import { isRemovable, SLOT_IDS, type SlotId, type Slots } from '../lib/slots'

export type { SlotId }

export interface ImageSlotsState {
  /** The slots on the page (see `Slots`). The first two are always there. */
  slots: Slots
  /** Sets or replaces a slot's image. (Annotations follow via annotationLayoutSync.) */
  setSlotImage: (slot: SlotId, image: LoadedImage) => void
  /** Empties a slot. */
  clearSlot: (slot: SlotId) => void
  /** Adds an empty slot, in the first place that's free. Does nothing once all are there. */
  addSlot: () => void
  /** Removes an added slot and its image. The first two can't be removed. */
  removeSlot: (slot: SlotId) => void
}

function sameImage(a: LoadedImage | null, b: LoadedImage | null): boolean {
  if (a === null || b === null) return a === b
  return a.dataUrl === b.dataUrl && a.name === b.name && a.width === b.width && a.height === b.height
}

/**
 * The state with one slot changed, or the same state when the slot already holds that value
 * or isn't there (an image that finishes loading after its slot was removed).
 */
function withSlot(
  state: ImageSlotsState,
  slot: SlotId,
  image: LoadedImage | null,
): ImageSlotsState | Pick<ImageSlotsState, 'slots'> {
  const current = state.slots[slot]
  if (current === undefined || sameImage(current, image)) return state
  return { slots: { ...state.slots, [slot]: image } }
}

export const useImageSlotsStore = create<ImageSlotsState>((set) => ({
  slots: { A: null, B: null },
  setSlotImage: (slot, image) => set((state) => withSlot(state, slot, image)),
  clearSlot: (slot) => set((state) => withSlot(state, slot, null)),
  addSlot: () =>
    set((state) => {
      const free = SLOT_IDS.find((id) => state.slots[id] === undefined)
      return free ? { slots: { ...state.slots, [free]: null } } : state
    }),
  removeSlot: (slot) =>
    set((state) => {
      if (!isRemovable(slot) || state.slots[slot] === undefined) return state
      const slots = { ...state.slots }
      delete slots[slot]
      return { slots }
    }),
}))
