import { flushSync } from 'react-dom'
import { useActiveSlotStore } from '../store/activeSlot'
import { useImageSlotsStore } from '../store/imageSlots'
import { dropOnSlot } from './slotDrop'
import { slotIds, type SlotId } from './slots'

/** The first empty slot with no image on the way, if any. */
function freeSlot(): SlotId | undefined {
  const { slots } = useImageSlotsStore.getState()
  const { loading } = useActiveSlotStore.getState()
  return slotIds(slots).find((id) => slots[id] === null && !loading.includes(id))
}

/**
 * Puts opened files in the slots and returns how many found one. The first goes to the slot
 * that was clicked, if any, as a paste does; the rest to the empty slots in order, adding
 * slots while there can be more. `render` applies a change at once: an added slot's card has
 * to be there to take its file.
 */
export function openIntoSlots(files: readonly File[], render: (change: () => void) => void = flushSync): number {
  let placed = 0
  for (const file of files) {
    const clicked = placed === 0 ? useActiveSlotStore.getState().active : null
    if (!clicked && !freeSlot()) render(useImageSlotsStore.getState().addSlot)
    const slot = clicked ?? freeSlot()
    if (!slot) break
    dropOnSlot(slot, { files: [file] })
    placed += 1
  }
  return placed
}
