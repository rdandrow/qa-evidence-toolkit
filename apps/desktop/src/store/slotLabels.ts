import { create } from 'zustand'
import type { SlotId } from './imageSlots'

export const DEFAULT_LABELS: Record<SlotId, string> = { A: 'Expected', B: 'Actual' }

/** Long enough for a build number or a device name; short enough to fit above an image. */
export const LABEL_MAX_LENGTH = 60

export interface SlotLabelsState {
  /**
   * Each image's label, as typed. It's drawn above the image on the canvas, so it's part
   * of an export. A blank label draws nothing; the band goes when every label is blank.
   * Keyed by slot, so it follows the slots when they become a list.
   */
  labels: Record<SlotId, string>
  setLabel: (slot: SlotId, text: string) => void
}

export const useSlotLabelsStore = create<SlotLabelsState>((set) => ({
  labels: { ...DEFAULT_LABELS },
  setLabel: (slot, text) =>
    set((state) => {
      const label = text.slice(0, LABEL_MAX_LENGTH)
      return state.labels[slot] === label ? state : { labels: { ...state.labels, [slot]: label } }
    }),
}))
