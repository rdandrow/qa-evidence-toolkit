import { useEffect, useRef } from 'react'
import { desktopApp } from './desktopApp'
import { isTyping } from './useAnnotationKeyboard'

export interface MenuCommandHandlers {
  onOpen: () => void
  onExport: () => void
  onCopy: () => void
  onUndo: () => void
  onRedo: () => void
  onShortcuts: () => void
  /** False while there's no canvas to act on. */
  hasImage: boolean
  /** True while something over the canvas has the keyboard (the shortcuts panel), as in `useAnnotationKeyboard`. */
  paused?: boolean
}

/**
 * Does what's chosen in the desktop app's menu bar, whose shortcuts come this way too (the
 * page leaves those keys alone, see `useAnnotationKeyboard`). Does nothing in a browser.
 */
export function useMenuCommands(handlers: MenuCommandHandlers) {
  const { hasImage } = handlers
  // The listener is added once and calls the latest handlers.
  const latest = useRef(handlers)
  useEffect(() => {
    latest.current = handlers
  })

  useEffect(() => desktopApp()?.setHasImage(hasImage), [hasImage])

  useEffect(
    () =>
      desktopApp()?.onCommand((command) => {
        const { onOpen, onExport, onCopy, onUndo, onRedo, onShortcuts, hasImage, paused } = latest.current
        if (command === 'open') return onOpen()
        if (command === 'shortcuts') return onShortcuts()
        // Undo is one menu item for two histories: a text field has its own. (execCommand is
        // deprecated, but it's the only way to reach that one.)
        if ((command === 'undo' || command === 'redo') && isTyping(document.activeElement)) {
          document.execCommand(command)
          return
        }
        if (!hasImage || paused) return
        ;({ export: onExport, copy: onCopy, undo: onUndo, redo: onRedo })[command]()
      }),
    [],
  )
}
