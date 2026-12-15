import { useEffect } from 'react'
import { exportKey, inMenu } from './useAnnotationKeyboard'

export interface ReportKeyboardHandlers {
  /** ⌘S (Ctrl+S off macOS): export the report, as the same key exports the comparison in Compare. */
  onExport: () => void
  /** False while there's no report that can be exported: the key is then the browser's (default true). */
  enabled?: boolean
  /** True while something over the report has the keyboard (the shortcuts panel): nothing acts. */
  paused?: boolean
}

/**
 * Report's one window-level shortcut, for a browser: in the desktop app the key is the menu's,
 * which sends a command instead (`useMenuCommands`). It works while typing too: a text field has
 * no use for the key, and the report is exported as it stands in the store.
 */
export function useReportKeyboard({ onExport, enabled = true, paused = false }: ReportKeyboardHandlers) {
  useEffect(() => {
    if (!enabled) return
    function onKeyDown(event: KeyboardEvent) {
      if (exportKey(event) !== 'export' || inMenu(event)) return
      event.preventDefault()
      // Once per press: holding the keys would otherwise export on every auto-repeat.
      if (!event.repeat && !paused) onExport()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onExport, enabled, paused])
}
