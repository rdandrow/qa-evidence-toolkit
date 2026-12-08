import { useEffect, useRef, type RefObject } from 'react'
import { useActiveSlotStore } from '../store/activeSlot'
import { useImageSlotsStore, type SlotId } from '../store/imageSlots'
import { getImageFileFromClipboard } from './clipboard'
import { pasteTarget } from './pasteTarget'
import { isTyping } from './useAnnotationKeyboard'

/**
 * Lets a slot take an image pasted anywhere on the page when it is the paste target (see
 * `pasteTarget`), and stops it being the active slot when something outside it is pressed.
 * A paste into a text field, or one with no image, is left to the browser.
 */
export function useSlotPaste(
  slot: SlotId,
  zone: RefObject<HTMLElement | null>,
  onFile: (file: File) => void,
): void {
  // The listeners are added once, so the slots keep their order; they call the latest onFile.
  const latestOnFile = useRef(onFile)
  useEffect(() => {
    latestOnFile.current = onFile
  })

  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      // Every slot listens; the one that takes the image marks the event as handled.
      if (event.defaultPrevented || isTyping(event.target)) return
      const file = getImageFileFromClipboard(event)
      if (!file) return
      const { active, setActive } = useActiveSlotStore.getState()
      if (pasteTarget(active, useImageSlotsStore.getState().slots) !== slot) return

      event.preventDefault()
      // The next paste goes to the next empty slot, not over this one again.
      setActive(null)
      latestOnFile.current(file)
    }

    function onPointerDown(event: PointerEvent) {
      const { active, setActive } = useActiveSlotStore.getState()
      if (active !== slot) return
      if (event.target instanceof Node && zone.current?.contains(event.target)) return
      setActive(null)
    }

    window.addEventListener('paste', onPaste)
    window.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.removeEventListener('paste', onPaste)
      window.removeEventListener('pointerdown', onPointerDown)
    }
  }, [slot, zone])
}
