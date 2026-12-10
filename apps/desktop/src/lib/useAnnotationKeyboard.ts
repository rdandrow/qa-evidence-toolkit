import { useEffect } from 'react'
import { desktopApp } from './desktopApp'

export interface AnnotationKeyboardHandlers {
  /** Delete or Backspace: remove the selected annotation. */
  onDelete: () => void
  /** Escape: clear the selection. */
  onDeselect: () => void
  /** ⌘Z (Ctrl+Z off macOS). */
  onUndo: () => void
  /** ⇧⌘Z (Ctrl+Shift+Z or Ctrl+Y off macOS). */
  onRedo: () => void
  /** ⌘S (Ctrl+S off macOS): save the comparison as a PNG. */
  onExport: () => void
  /** ⇧⌘C (Ctrl+Shift+C off macOS): copy the comparison as an image. */
  onCopy: () => void
  /** False while there's no canvas to act on (default true). */
  enabled?: boolean
  /** True while something over the canvas has the keyboard (the shortcuts panel): nothing acts. */
  paused?: boolean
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

/** True when the key was typed into a text field, where editing keys belong to it. */
export function isTyping(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(EDITABLE) !== null
}

/** The undo or redo shortcut `event` is, if either. */
function historyKey(event: KeyboardEvent): 'undo' | 'redo' | null {
  if (!(event.metaKey || event.ctrlKey) || event.altKey) return null
  const key = event.key.toLowerCase()
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo'
  if (key === 'y' && event.ctrlKey && !event.shiftKey) return 'redo'
  return null
}

/** The export or copy shortcut `event` is, if either. */
function exportKey(event: KeyboardEvent): 'export' | 'copy' | null {
  if (!(event.metaKey || event.ctrlKey) || event.altKey) return null
  const key = event.key.toLowerCase()
  if (key === 's' && !event.shiftKey) return 'export'
  if (key === 'c' && event.shiftKey) return 'copy'
  return null
}

/** Window-level shortcuts for the annotation canvas. */
export function useAnnotationKeyboard({
  onDelete,
  onDeselect,
  onUndo,
  onRedo,
  onExport,
  onCopy,
  enabled = true,
  paused = false,
}: AnnotationKeyboardHandlers) {
  useEffect(() => {
    if (!enabled) return
    function onKeyDown(event: KeyboardEvent) {
      // Export and copy work while typing too: a text field has no use for those keys, and
      // an open text edit is committed before the image is made.
      // In the desktop app these keys belong to the menu bar (see `useMenuCommands`).
      const menuOwnsKeys = desktopApp() !== undefined
      const output = exportKey(event)
      if (output && menuOwnsKeys) return
      if (output) {
        event.preventDefault()
        // Once per press: holding the keys would otherwise download a file per auto-repeat.
        if (event.repeat || paused) return
        if (output === 'export') onExport()
        else onCopy()
        return
      }
      if (paused || isTyping(event.target)) return
      const history = historyKey(event)
      if (history && menuOwnsKeys) return
      if (history) {
        event.preventDefault()
        if (history === 'undo') onUndo()
        else onRedo()
      } else if (event.key === 'Delete' || event.key === 'Backspace') onDelete()
      else if (event.key === 'Escape') onDeselect()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onDelete, onDeselect, onUndo, onRedo, onExport, onCopy, enabled, paused])
}
