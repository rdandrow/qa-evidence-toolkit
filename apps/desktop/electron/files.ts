import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { OpenedFile, OpenedFiles, SaveResult } from '../src/lib/desktopApp'

/** The native dialogs, which `main.ts` supplies. */
export interface Dialogs {
  /** Where to save, starting from `defaultPath`, or null when it's cancelled. */
  save: (defaultPath: string) => Promise<string | null>
  /** The files to open, starting from `defaultPath`: none when it's cancelled. */
  open: (defaultPath: string) => Promise<string[]>
  /** Whether to close and lose what wasn't exported. */
  confirmClose: () => Promise<boolean>
}

/** The image types the page can draw, by file extension. */
const IMAGE_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
}

export const IMAGE_EXTENSIONS = Object.keys(IMAGE_TYPES)

/** More than any comparison holds: only a mistake asks for this many. */
const TOO_MANY = 100

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47]

const isPng = (bytes: unknown): bytes is Uint8Array =>
  bytes instanceof Uint8Array && PNG_SIGNATURE.every((byte, i) => bytes[i] === byte)

async function read(file: string): Promise<OpenedFile> {
  const type = IMAGE_TYPES[path.extname(file).slice(1).toLowerCase()] ?? ''
  // An unreadable file is handed on empty: its slot then says it couldn't be loaded.
  const bytes = await readFile(file).then(
    (content) => new Uint8Array(content),
    () => new Uint8Array(),
  )
  return { name: path.basename(file), type, bytes }
}

/**
 * Everything the app asks through a dialog: where to save, what to open, and whether to close
 * with work that wasn't exported. The page never names a path: it suggests a file name, and
 * the person picks the place in a dialog, one dialog at a time.
 */
export function createFiles(dialogs: Dialogs, startFolder: string) {
  // Where images were last saved to, and opened from: macOS no longer remembers it for
  // Electron's dialogs.
  let saveFolder = startFolder
  let openFolder = startFolder
  let asking = false
  const writing = new Set<Promise<void>>()

  async function write(file: string, bytes: Uint8Array) {
    const written = writeFile(file, bytes)
    writing.add(written)
    try {
      await written
    } finally {
      writing.delete(written)
    }
  }

  async function ask<T>(dialog: () => Promise<T>, busy: T): Promise<T> {
    if (asking) return busy
    asking = true
    try {
      return await dialog()
    } finally {
      asking = false
    }
  }

  return {
    async saveImage(name: unknown, png: unknown): Promise<SaveResult> {
      if (typeof name !== 'string' || path.basename(name) !== name || !isPng(png)) {
        throw new Error('Not an image to save')
      }
      // Said and not passed off as a cancel: this export is lost, and its dialog was never seen.
      if (asking) return { status: 'failed', reason: 'Another dialog is open' }
      const file = await ask(() => dialogs.save(path.join(saveFolder, name)), null)
      if (file === null) return { status: 'cancelled' }
      try {
        await write(file, png)
      } catch (error) {
        const code = error instanceof Error && 'code' in error ? ` (${String(error.code)})` : ''
        return { status: 'failed', reason: `The file could not be saved there${code}` }
      }
      saveFolder = path.dirname(file)
      return { status: 'saved', name: path.basename(file) }
    },

    async openImages(most: unknown): Promise<OpenedFiles> {
      if (typeof most !== 'number' || !Number.isInteger(most) || most < 1 || most > TOO_MANY) {
        throw new Error('Not a number of images')
      }
      const chosen = await ask(() => dialogs.open(openFolder), [])
      if (chosen.length > 0) openFolder = path.dirname(chosen[0])
      const files = await Promise.all(chosen.slice(0, most).map(read))
      return { files, leftOut: chosen.length - files.length }
    },

    /** False while another dialog is up: that one is answered first. */
    confirmClose: () => ask(dialogs.confirmClose, false),

    /** Whether a file is being written: ending the app now would cut it short. */
    isSaving: () => writing.size > 0,

    /** Resolves when nothing is being written any more, whether or not it went well. */
    async finishSaving() {
      await Promise.allSettled(writing)
    },

    /** Whether a dialog is open, and the keyboard is its own. */
    isAsking: () => asking,
  }
}
