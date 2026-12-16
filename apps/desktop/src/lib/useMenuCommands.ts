import { useEffect, useRef } from 'react'
import { desktopApp, type MenuView } from './desktopApp'
import { isTyping } from './useAnnotationKeyboard'

export interface MenuCommandHandlers {
  onOpen: () => void
  onExport: () => void
  onCopy: () => void
  onUndo: () => void
  onRedo: () => void
  onShortcuts: () => void
  /** The tab these are for: the menu names its Export for it. */
  view: MenuView
  /** False while the tab has nothing to act on: no canvas, or no report that can be exported. */
  canExport: boolean
}

/**
 * Does what's chosen in the desktop app's menu bar, whose shortcuts come this way too (the
 * page leaves those keys alone, see `useAnnotationKeyboard`). Does nothing in a browser.
 */
export function useMenuCommands(handlers: MenuCommandHandlers) {
  const { view, canExport } = handlers
  // The listener is added once and calls the latest handlers.
  const latest = useRef(handlers)
  useEffect(() => {
    latest.current = handlers
  })

  // In braces: whatever the bridge's call returns must not be taken for the effect's cleanup.
  useEffect(() => {
    desktopApp()?.setMenuState({ view, canExport })
  }, [view, canExport])

  useEffect(
    () =>
      desktopApp()?.onCommand((command) => {
        const { onOpen, onExport, onCopy, onUndo, onRedo, onShortcuts, canExport } = latest.current
        if (command === 'open') return onOpen()
        if (command === 'shortcuts') return onShortcuts()
        // Undo is one menu item for two histories: a text field has its own. (execCommand is
        // deprecated, but it's the only way to reach that one.)
        if ((command === 'undo' || command === 'redo') && isTyping(document.activeElement)) {
          document.execCommand(command)
          return
        }
        if (!canExport) return
        ;({ export: onExport, copy: onCopy, undo: onUndo, redo: onRedo })[command]()
      }),
    [],
  )
}
