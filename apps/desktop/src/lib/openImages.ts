import { flushSync } from 'react-dom'
import { useActiveSlotStore } from '../store/activeSlot'
import { useAppViewStore } from '../store/appView'
import { useImageSlotsStore } from '../store/imageSlots'
import { useNoticeStore } from '../store/notice'
import { desktopApp } from './desktopApp'
import { dropOnSlot } from './slotDrop'
import { SLOT_IDS, slotIds, type SlotId } from './slots'

/** The first empty slot with no image on the way, if any. */
function freeSlot(): SlotId | undefined {
  const { slots } = useImageSlotsStore.getState()
  const { loading } = useActiveSlotStore.getState()
  return slotIds(slots).find((id) => slots[id] === null && !loading.includes(id))
}

/**
 * Puts opened files in the slots and returns how many found one. The first goes to the slot
 * that was clicked, if any, as a paste does; the rest to the empty slots in order, adding
 * slots while there can be more. `render` applies a change at once (React's `flushSync`): an
 * added slot's card has to be there to take its file.
 */
export function openIntoSlots(files: readonly File[], render: (change: () => void) => void): number {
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

/** Asks for image files (desktop app) and puts them in the slots, showing Compare once some are chosen. */
async function openImages() {
  const opened = await desktopApp()?.openImages(SLOT_IDS.length)
  if (!opened || opened.files.length === 0) return
  // The slots' cards have to be there to take the files.
  flushSync(() => useAppViewStore.getState().setView('compare'))
  const files = opened.files.map(({ name, type, bytes }) => new File([bytes], name, { type }))
  const { show, clear } = useNoticeStore.getState()
  clear()
  const left = opened.leftOut + files.length - openIntoSlots(files, flushSync)
  if (left > 0) {
    const were = left === 1 ? 'was' : 'were'
    show(`A comparison holds ${SLOT_IDS.length} images, so ${left} of the files ${were} left out.`, 'error')
  }
}

/** File > Open Images… in the desktop app's menu, from either tab. */
export function openImagesFromMenu() {
  openImages().catch((error: unknown) =>
    useNoticeStore
      .getState()
      .show(`Couldn't open the images: ${error instanceof Error ? error.message : String(error)}`, 'error'),
  )
}
