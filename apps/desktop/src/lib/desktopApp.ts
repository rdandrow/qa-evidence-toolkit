/**
 * The desktop app's side of things, for the page: what the Electron shell (`electron/`) offers
 * through its preload script. In a browser there is none, and the page manages without: an
 * export is a download, and the page hears its own shortcuts. Types and one accessor only;
 * nothing under `src` imports Electron.
 */

/** What a menu item asks the page to do. */
export type MenuCommand = 'open' | 'export' | 'copy' | 'undo' | 'redo' | 'shortcuts'

export type SaveResult =
  | { status: 'saved'; name: string }
  | { status: 'cancelled' }
  | { status: 'failed'; reason: string }

/** An image file chosen in the Open dialog. Empty bytes mean it couldn't be read. */
export interface OpenedFile {
  name: string
  type: string
  bytes: Uint8Array<ArrayBuffer>
}

export interface DesktopApp {
  /** Asks where to save a PNG, starting from `name`, and writes it there. */
  saveImage: (name: string, png: Uint8Array<ArrayBuffer>) => Promise<SaveResult>
  /** Asks for image files. None when the dialog is cancelled. */
  openImages: () => Promise<OpenedFile[]>
  /** Tells the menu whether there's an image, so it can offer Export and Copy. */
  setHasImage: (hasImage: boolean) => void
  /** Calls `handler` for each menu item chosen. Returns a function that stops it. */
  onCommand: (handler: (command: MenuCommand) => void) => () => void
}

declare global {
  interface Window {
    /** Only in the desktop app. */
    desktopApp?: DesktopApp
  }
}

export function desktopApp(): DesktopApp | undefined {
  return window.desktopApp
}
