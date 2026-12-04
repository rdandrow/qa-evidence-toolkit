import { create } from 'zustand'
import type { LoadedImage } from '../lib/image'
import { useAnnotationsStore } from './annotations'

export type SlotId = 'A' | 'B'

export interface ImageSlotsState {
  slots: Record<SlotId, LoadedImage | null>
  /** Sets or replaces a slot's image. Clears the annotations, which belong to the old images. */
  setSlotImage: (slot: SlotId, image: LoadedImage) => void
  /** Empties a slot. Clears the annotations, which belong to the old images. */
  clearSlot: (slot: SlotId) => void
}

// Annotations are positioned on the layout of the current pair of images; a different
// image changes that layout, so annotations drawn on the old one would land in the wrong
// place. (Undo, in step 6, will cover clearing them by mistake.)
const clearAnnotations = () => useAnnotationsStore.getState().clear()

export const useImageSlotsStore = create<ImageSlotsState>((set) => ({
  slots: { A: null, B: null },
  setSlotImage: (slot, image) => {
    clearAnnotations()
    set((state) => ({ slots: { ...state.slots, [slot]: image } }))
  },
  clearSlot: (slot) => {
    clearAnnotations()
    set((state) => ({ slots: { ...state.slots, [slot]: null } }))
  },
}))
