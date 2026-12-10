import { create } from 'zustand'
import type { SlotId } from './imageSlots'

export const DEFAULT_LABELS: Record<SlotId, string> = {
  A: 'Expected',
  B: 'Actual',
  C: 'Image 3',
  D: 'Image 4',
}

/**
 * Long enough for a build number and a device name (suite handoff, section 4, "The longest
 * label").
 */
export const LABEL_MAX_LENGTH = 60

/** How long a label is when its card starts to count the characters. */
export const LABEL_COUNTER_FROM = 45

/** The text cut to the limit, without leaving half of a two-unit character (an emoji) at the end. */
function withinLimit(text: string): string {
  const cut = text.slice(0, LABEL_MAX_LENGTH)
  const last = cut.charCodeAt(cut.length - 1)
  return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut
}

export interface SlotLabelsState {
  /**
   * Each image's label, as typed. It's drawn above the image on the canvas, so it's part
   * of an export. A blank label draws nothing; the band goes when every label is blank.
   * Every slot has one, on the page or not.
   */
  labels: Record<SlotId, string>
  setLabel: (slot: SlotId, text: string) => void
}

export const useSlotLabelsStore = create<SlotLabelsState>((set) => ({
  labels: { ...DEFAULT_LABELS },
  setLabel: (slot, text) =>
    set((state) => {
      const label = withinLimit(text)
      return state.labels[slot] === label ? state : { labels: { ...state.labels, [slot]: label } }
    }),
}))
