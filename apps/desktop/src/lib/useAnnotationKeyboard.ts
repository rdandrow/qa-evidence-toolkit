import { useEffect } from 'react'

export interface AnnotationKeyboardHandlers {
  /** Delete or Backspace: remove the selected annotation. */
  onDelete: () => void
  /** Escape: clear the selection. */
  onDeselect: () => void
  /** False while there's no canvas to act on (default true). */
  enabled?: boolean
}

// Fields that take typing, where Backspace and Escape belong to the field. Selects, color
// pickers and buttons don't, so the shortcuts still work while toolbar controls have focus.
const EDITABLE = [
  'textarea',
  '[contenteditable=""]',
  '[contenteditable="true"]',
  'input:not([type])',
  ...['text', 'search', 'email', 'url', 'tel', 'password', 'number'].map(
    (type) => `input[type="${type}"]`,
  ),
].join(', ')

/** True when the key was typed into a text field, where Backspace and Escape belong to it. */
function isTyping(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(EDITABLE) !== null
}

/** Window-level shortcuts for the annotation canvas. */
export function useAnnotationKeyboard({
  onDelete,
  onDeselect,
  enabled = true,
}: AnnotationKeyboardHandlers) {
  useEffect(() => {
    if (!enabled) return
    function onKeyDown(event: KeyboardEvent) {
      if (isTyping(event.target)) return
      if (event.key === 'Delete' || event.key === 'Backspace') onDelete()
      else if (event.key === 'Escape') onDeselect()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onDelete, onDeselect, enabled])
}
