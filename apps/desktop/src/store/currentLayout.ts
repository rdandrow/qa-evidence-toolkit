import { layoutSlots, type SlotLayout } from '../lib/slots'
import { useImageSlotsStore } from './imageSlots'
import { useLayoutModeStore } from './layoutMode'
import { useSlotLabelsStore } from './slotLabels'

/** The layout the canvas is drawn with now, or null while no image is in. */
export function currentLayout(): SlotLayout | null {
  return layoutSlots(
    useImageSlotsStore.getState().slots,
    useLayoutModeStore.getState().mode,
    useSlotLabelsStore.getState().labels,
  )
}
