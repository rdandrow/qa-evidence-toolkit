/**
 * The desktop app's side of things, for the page: what the Electron shell (`electron/`) offers
 * through its preload script. In a browser there is none, and the page manages without: an
 * export is a download, and the page hears its own shortcuts. Types and one accessor only;
 * nothing under `src` imports Electron.
 */

/** What a menu item asks the page to do. */
export type MenuCommand = 'open' | 'export' | 'copy' | 'undo' | 'redo' | 'shortcuts'

/** A tab of the app, as the menu knows it: the File menu's Export is named for it. */
export type MenuView = 'compare' | 'report'

/** What the menu needs to know of the page: which tab shows, and whether it has anything to export. */
export interface MenuState {
  view: MenuView
  canExport: boolean
}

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

export interface OpenedFiles {
  files: OpenedFile[]
  /** How many more were chosen than asked for. They weren't read. */
  leftOut: number
}

/**
 * The most files `saveReport` takes: `report.md` and its attachments. The main process refuses
 * more (a guard on what the page sends); the page stops a report short of it (`MAX_ATTACHMENTS`).
 */
export const MOST_REPORT_FILES = 256

/** A file of a report, by its name in the report's folder. */
export interface ReportFile {
  name: string
  bytes: Uint8Array<ArrayBuffer>
}

export interface DesktopApp {
  /** The OS version, such as `26.1.0` on macOS: for a report's environment. */
  systemVersion: string
  /** Asks where to save a PNG, starting from `name`, and writes it there. */
  saveImage: (name: string, png: Uint8Array<ArrayBuffer>) => Promise<SaveResult>
  /**
   * Asks where to save a report, starting from a folder named `folder`, then makes that folder
   * and writes `files` in it.
   */
  saveReport: (folder: string, files: ReportFile[]) => Promise<SaveResult>
  /** Asks for image files and reads `most` of them at most. None when the dialog is cancelled. */
  openImages: (most: number) => Promise<OpenedFiles>
  /**
   * Tells the menu which tab shows and whether it has something to export, so File > Export is
   * named for it ("Export PNG…", "Export Report…") and offered, and Copy is offered in Compare.
   */
  setMenuState: (state: MenuState) => void
  /** Tells the app whether closing would lose work, so it can ask first. */
  setUnexportedWork: (unexported: boolean) => void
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
