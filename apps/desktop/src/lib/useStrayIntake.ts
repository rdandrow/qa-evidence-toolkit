import { useEffect } from 'react'
import { STILL_LOADING, useActiveSlotStore } from '../store/activeSlot'
import { useAppViewStore } from '../store/appView'
import { useImageSlotsStore } from '../store/imageSlots'
import { useLayoutModeStore } from '../store/layoutMode'
import { useNoticeStore } from '../store/notice'
import { clipboardHasText, getImageFileFromClipboard } from './clipboard'
import { pasteTarget } from './pasteTarget'
import { SLOT_IDS } from './slots'
import { isTyping } from './useAnnotationKeyboard'

export const NO_SLOT_FOR_DROP = 'Drop a screenshot file on one of the image slots.'
export const NO_SLOT_FOR_PASTE = 'Every slot is full. Click the one to replace, then paste again.'
export const NO_IMAGE_TO_PASTE = 'There’s no image on the clipboard.'
export const SCREENSHOTS_GO_IN_COMPARE = 'Screenshots go in Compare. Switch to the Compare tab to add one.'

/** Whether the browser would open what's being dragged in place of the app. */
function wouldReplacePage(event: DragEvent): boolean {
  const types = event.dataTransfer?.types ?? []
  if (types.includes('Files')) return true
  // A link dropped in a text field is inserted there.
  return types.includes('text/uri-list') && !isTyping(event.target)
}

/** Whether Report shows, where Compare's slots aren't there to take a screenshot. */
const inReport = () => useAppViewStore.getState().view === 'report'

/**
 * Catches a drop or a paste that no slot takes. Left alone, a file or link dropped outside a
 * slot is opened by the browser in place of the app, and the work is lost; a paste with
 * nowhere to go does nothing, without a word. A drop or paste that a slot does take clears the
 * last message, and so does a change that may have put a problem right. Mount it once, at the
 * top of the app.
 */
export function useStrayIntake(): void {
  useEffect(() => {
    const { show, clear, clearProblem } = useNoticeStore.getState()

    function onDragOver(event: DragEvent) {
      if (!event.defaultPrevented && wouldReplacePage(event)) event.preventDefault()
    }

    // React's handlers (the slots, the Add button, the canvas's empty panels) have run by
    // the time a drop gets to the window: one that took it has marked it as handled.
    function onDrop(event: DragEvent) {
      if (event.defaultPrevented) clear()
      else if (wouldReplacePage(event)) {
        event.preventDefault()
        show(inReport() ? SCREENSHOTS_GO_IN_COMPARE : NO_SLOT_FOR_DROP, 'error')
      }
    }

    // The slots listen on the window too, in no fixed order, so this asks the same question
    // they do (`pasteTarget`) and not whether one has already answered.
    function onPaste(event: ClipboardEvent) {
      if (isTyping(event.target) && clipboardHasText(event)) return
      if (!getImageFileFromClipboard(event)) {
        show(NO_IMAGE_TO_PASTE, 'error')
        return
      }
      // Compare's slots aren't there to take it.
      if (inReport()) {
        show(SCREENSHOTS_GO_IN_COMPARE, 'error')
        return
      }
      const { active, loading } = useActiveSlotStore.getState()
      if (pasteTarget(active, useImageSlotsStore.getState().slots, loading) === null) show(NO_SLOT_FOR_PASTE, 'error')
      else clear()
    }

    // A problem is about the images as they were ("every slot is full", "too large in this
    // mode"), so it goes when the user changes them. An image that was already on the way
    // arriving isn't that: it would take away a message nobody has read yet.
    const stops = [
      // A problem is also about the tab it was shown on: "switch to the Compare tab" has been
      // done once Compare shows.
      useAppViewStore.subscribe(clearProblem),
      useLayoutModeStore.subscribe(clearProblem),
      useImageSlotsStore.subscribe((now, before) => {
        const emptied = SLOT_IDS.some((id) => now.slots[id] !== before.slots[id] && !now.slots[id])
        if (emptied) clearProblem()
      }),
      useActiveSlotStore.subscribe((now, before) => {
        const started = now.loading.length > before.loading.length
        const allIn = now.loading.length === 0 && before.loading.length > 0
        const waiting = useNoticeStore.getState().notice?.message.includes(STILL_LOADING)
        if (started || (allIn && waiting)) clearProblem()
      }),
    ]

    window.addEventListener('dragover', onDragOver)
    window.addEventListener('drop', onDrop)
    window.addEventListener('paste', onPaste)
    return () => {
      stops.forEach((stop) => stop())
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('drop', onDrop)
      window.removeEventListener('paste', onPaste)
    }
  }, [])
}
