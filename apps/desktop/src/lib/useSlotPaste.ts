import { useEffect, useRef, type RefObject } from 'react'
import { useActiveSlotStore } from '../store/activeSlot'
import { useImageSlotsStore, type SlotId } from '../store/imageSlots'
import { useShortcutsHelpStore } from '../store/shortcutsHelp'
import { clipboardHasText, getImageFileFromClipboard } from './clipboard'
import { pasteTarget } from './pasteTarget'
import { isTyping } from './useAnnotationKeyboard'

/**
 * Lets a slot take an image pasted anywhere on the page when it is the paste target (see
 * `pasteTarget`), and stops it being the active slot when something outside it is pressed or
 * focused, or on Escape, so the keyboard can end its turn too.
 * A paste with no image is left to the browser, and so is text pasted into a text field.
 * A screenshot (an image and no text) is an image paste wherever the focus is: a slot's
 * label field keeps the focus after a rename, and a paste then must still land in a slot.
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
      if (event.defaultPrevented) return
      const file = getImageFileFromClipboard(event)
      if (!file) return
      if (isTyping(event.target) && clipboardHasText(event)) return
      const { active, loading } = useActiveSlotStore.getState()
      if (pasteTarget(active, useImageSlotsStore.getState().slots, loading) !== slot) return

      event.preventDefault()
      latestOnFile.current(file)
    }

    function endTurn() {
      const { active, setActive } = useActiveSlotStore.getState()
      if (active === slot) setActive(null)
    }

    // A press, or the keyboard focus, landing outside the zone. Not the shortcuts panel taking
    // the focus: it says to click a slot and then paste, so reading it mustn't undo the click.
    function onLeave(event: Event) {
      if (event.type === 'focusin' && useShortcutsHelpStore.getState().open) return
      if (event.target instanceof Node && zone.current?.contains(event.target)) return
      endTurn()
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') endTurn()
    }

    window.addEventListener('paste', onPaste)
    window.addEventListener('pointerdown', onLeave)
    window.addEventListener('focusin', onLeave)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('paste', onPaste)
      window.removeEventListener('pointerdown', onLeave)
      window.removeEventListener('focusin', onLeave)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [slot, zone])
}
