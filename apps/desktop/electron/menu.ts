import type { MenuItemConstructorOptions } from 'electron'
import type { MenuCommand } from '../src/lib/desktopApp'

interface MenuOptions {
  /** Passes a menu item on to the page. */
  send: (command: MenuCommand) => void
  development: boolean
}

/** The items that need an image to act on. */
export const NEEDS_IMAGE = ['export', 'copy'] as const satisfies MenuCommand[]

/**
 * The menu bar. It owns the shortcuts it lists: the page ignores them in the desktop app (see
 * `useAnnotationKeyboard`), so a key acts once, whichever of the two hears it first.
 *
 * Undo and Redo are the page's, not the standard roles, which only know text fields. There's
 * no Reload: it would throw the work away.
 */
export function menuTemplate({ send, development }: MenuOptions): MenuItemConstructorOptions[] {
  const command = (id: MenuCommand, label: string, accelerator?: string): MenuItemConstructorOptions => ({
    id,
    label,
    accelerator,
    enabled: !(NEEDS_IMAGE as readonly string[]).includes(id),
    click: () => send(id),
  })
  return [
    { role: 'appMenu' },
    {
      label: 'File',
      submenu: [
        command('open', 'Open Images…', 'CmdOrCtrl+O'),
        { type: 'separator' },
        command('export', 'Export PNG…', 'CmdOrCtrl+S'),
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
