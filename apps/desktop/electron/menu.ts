import type { KeyboardEvent, MenuItemConstructorOptions } from 'electron'
import type { MenuCommand, MenuView } from '../src/lib/desktopApp'

interface MenuOptions {
  /** Passes a menu item on to the page. */
  send: (command: MenuCommand) => void
  development: boolean
}

/** Longer than macOS waits before a held key starts to repeat, and than between repeats. */
const REPEAT_MS = 600

/**
 * `act`, but once per key press: macOS repeats a menu shortcut while its key is held, and
 * nothing in the event says so. A choice made with the mouse always counts.
 */
export function withoutRepeats(act: () => void): (byKey: boolean) => void {
  let last = -Infinity
  return (byKey) => {
    const repeated = byKey && Date.now() - last < REPEAT_MS
    if (byKey) last = Date.now()
    if (!repeated) act()
  }
}

/** File > Export, named for what the tab showing exports. ⌘S is the same key in each. */
export const EXPORT_LABELS: Record<MenuView, string> = { compare: 'Export PNG…', report: 'Export Report…' }

const isView = (view: unknown): view is MenuView => typeof view === 'string' && Object.hasOwn(EXPORT_LABELS, view)

/**
 * How the items that depend on the page look, from what the page last said (`setMenuState`):
 * Export is named for the tab and on while it has something to export; copying the comparison
 * is Compare's alone. Anything but a state the page would send offers nothing.
 */
export function menuItemStates(state: unknown) {
  const { view, canExport } = (typeof state === 'object' && state !== null ? state : {}) as Record<string, unknown>
  const shown: MenuView = isView(view) ? view : 'compare'
  const enabled = isView(view) && canExport === true
  return {
    export: { label: EXPORT_LABELS[shown], enabled },
    copy: { enabled: enabled && shown === 'compare' },
  } satisfies Partial<Record<MenuCommand, { label?: string; enabled: boolean }>>
}

/**
 * The menu bar. It owns the shortcuts it lists: the page ignores them in the desktop app (see
 * `useAnnotationKeyboard`), so a key acts once, whichever of the two hears it first.
 *
 * Undo and Redo are the page's, not the standard roles, which only know text fields. There's
 * no Reload: it would throw the work away.
 */
export function menuTemplate({ send, development }: MenuOptions): MenuItemConstructorOptions[] {
  const command = (id: MenuCommand, label: string, accelerator?: string): MenuItemConstructorOptions => {
    const once = withoutRepeats(() => send(id))
    // Holding undo or redo steps back through the history, as it does in a browser.
    const repeats = id === 'undo' || id === 'redo'
    return {
      id,
      label,
      accelerator,
      // Export and Copy wait to hear from the page that there's something to act on.
      enabled: id !== 'export' && id !== 'copy',
      // No event when code chooses the item, as the desktop tests do.
      click: (_item, _window, event?: KeyboardEvent) =>
        repeats ? send(id) : once(event?.triggeredByAccelerator === true),
    }
  }
  return [
    { role: 'appMenu' },
    {
      label: 'File',
      submenu: [
        command('open', 'Open Images…', 'CmdOrCtrl+O'),
        { type: 'separator' },
        command('export', menuItemStates(undefined).export.label, 'CmdOrCtrl+S'),
        { type: 'separator' },
        { role: 'close' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        command('undo', 'Undo', 'CmdOrCtrl+Z'),
        command('redo', 'Redo', 'Shift+CmdOrCtrl+Z'),
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        command('copy', 'Copy Comparison as Image', 'Shift+CmdOrCtrl+C'),
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        ...(development ? [{ type: 'separator' } as const, { role: 'toggleDevTools' } as const] : []),
      ],
    },
    { role: 'windowMenu' },
    { role: 'help', submenu: [command('shortcuts', 'Keyboard Shortcuts')] },
  ]
}

interface Routes {
  toPage: (command: MenuCommand) => void
  /** Sends a standard macOS action to whatever native control has the keyboard. */
  toNative: (action: string) => void
}

/**
 * Where a chosen command goes. While a Save or Open dialog is up the keyboard is the dialog's:
 * undo and redo are for the file name being typed there, and nothing is for the page behind it.
 */
export function routeCommand(command: MenuCommand, dialogOpen: boolean, { toPage, toNative }: Routes) {
  if (!dialogOpen) toPage(command)
  else if (command === 'undo' || command === 'redo') toNative(`${command}:`)
}
