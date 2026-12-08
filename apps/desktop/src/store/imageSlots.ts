import { create } from 'zustand'
import type { LoadedImage } from '../lib/image'

export type SlotId = 'A' | 'B'

export interface ImageSlotsState {
  slots: Record<SlotId, LoadedImage | null>
  /** Sets or replaces a slot's image. (Annotations follow via annotationLayoutSync.) */
  setSlotImage: (slot: SlotId, image: LoadedImage) => void
  /** Empties a slot. */
  clearSlot: (slot: SlotId) => void
}

function sameImage(a: LoadedImage | null, b: LoadedImage | null): boolean {
  if (a === null || b === null) return a === b
  return a.dataUrl === b.dataUrl && a.name === b.name && a.width === b.width && a.height === b.height
}

/** The state with one slot changed, or the same state when the slot already holds that value. */
function withSlot(
  state: ImageSlotsState,
  slot: SlotId,
  image: LoadedImage | null,
): ImageSlotsState | Pick<ImageSlotsState, 'slots'> {
  return sameImage(state.slots[slot], image) ? state : { slots: { ...state.slots, [slot]: image } }
}

export const useImageSlotsStore = create<ImageSlotsState>((set) => ({
  slots: { A: null, B: null },
  setSlotImage: (slot, image) => set((state) => withSlot(state, slot, image)),
  clearSlot: (slot) => set((state) => withSlot(state, slot, null)),
}))
