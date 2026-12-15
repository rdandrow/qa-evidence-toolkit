import type Konva from 'konva'
import type { LayoutResult } from './layout'

/**
 * Exporting the comparison as a PNG (suite handoff, section 7.1). The image is the
 * composite canvas at its native size, the size `computeLayout` gives, not the scaled
 * copy on screen: annotations and labels are stored and drawn in those pixels.
 */

/** Konva name for nodes that show on screen but aren't part of the image (a draft being drawn). */
export const NOT_EXPORTED_NAME = 'not-exported'

/** What's behind the images, in gaps and letterbox space: white, on screen and exported (owner's choice). */
export const CANVAS_BACKGROUND = '#ffffff'

/** The parts of a Konva Stage an export uses. */
export type ExportableStage = Pick<Konva.Stage, 'find' | 'scale' | 'toCanvas'>

export interface CanvasSize {
  width: number
  height: number
}

/** The most a browser draws on one canvas: past either limit Chromium's stays blank (measured). */
const MAX_CANVAS_SIDE = 65_535
const MAX_CANVAS_AREA = 16_384 * 16_384

export function fitsOneCanvas({ width, height }: CanvasSize): boolean {
  return width <= MAX_CANVAS_SIDE && height <= MAX_CANVAS_SIDE && width * height <= MAX_CANVAS_AREA
}

const pad = (value: number) => String(value).padStart(2, '0')

/** `comparison-2026-12-08-1430.png`: the local date and time, to the minute. */
export function exportFileName(date: Date): string {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  return `comparison-${day}-${pad(date.getHours())}${pad(date.getMinutes())}.png`
}

/**
 * Draws the stage at scale 1, from canvas column `x`, into a canvas of exactly `size`, leaving out the resize
 * handles and anything named `NOT_EXPORTED_NAME`, then puts the stage back as it was.
 *
 * Scaling the displayed Stage back up isn't enough: its size is floored for display, so
 * the result could be a pixel short. Konva draws on the next animation frame, and all of
 * this runs in one task, so the screen never shows the stage at scale 1 or without its
 * handles.
 */
export function renderAtNativeSize(stage: ExportableStage, size: CanvasSize, x = 0): HTMLCanvasElement {
  const hidden = [...stage.find('Transformer'), ...stage.find(`.${NOT_EXPORTED_NAME}`)].filter((node) =>
    node.visible(),
  )
  const scale = stage.scale()
  hidden.forEach((node) => node.visible(false))
  try {
    stage.scale({ x: 1, y: 1 })
    return stage.toCanvas({ x, y: 0, width: size.width, height: size.height, pixelRatio: 1 })
  } finally {
    stage.scale(scale)
    hidden.forEach((node) => node.visible(true))
  }
}

/** A column of the drawn canvas an export keeps, copied from one x to another. */
export interface ExportStrip {
  from: number
  to: number
  width: number
}

/**
 * How to cut the empty panels of missing images out of `shown` (the layout on screen) to
 * get `exported` (the same images laid out without them). A missing image never changes
 * the others but to move them sideways, so whole columns can be copied. Neighbours are copied in
 * one piece, with the gap between them, so a shape drawn across two images stays whole.
 */
export function exportStrips(shown: LayoutResult, exported: LayoutResult): ExportStrip[] {
  const columns: ExportStrip[] = []
  let kept = 0
  let previousKept = false
  shown.cells.forEach((cell, i) => {
    const keep = shown.images[i] !== null
    if (keep) {
      const to = exported.cells[kept++].x
      if (previousKept) {
        const column = columns[columns.length - 1]
        column.width = cell.x + cell.width - column.from
      } else columns.push({ from: cell.x, to, width: cell.width })
    }
    previousKept = keep
  })
  return columns
}

/**
 * A canvas of exactly `size` with those strips side by side. `draw` gives each one, `width`
 * columns from `x`: drawn one at a time, so the empty panels between them never need canvas
 * space, which a browser has only so much of.
 */
export function drawStrips(
  draw: (x: number, width: number) => HTMLCanvasElement,
  strips: ExportStrip[],
  size: CanvasSize,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('The image could not be drawn')
  context.fillStyle = CANVAS_BACKGROUND
  context.fillRect(0, 0, size.width, size.height)
  for (const { from, to, width } of strips) {
    context.drawImage(draw(from, width), to, 0)
  }
  return canvas
}

const PNG_DATA_URL = 'data:image/png;base64,'

/**
 * The canvas as a PNG, encoded at once with `toDataURL` and not with `toBlob`. Chromium's
 * `toBlob` encodes a PNG in the page's idle time, and when it gets none it waits for its own
 * time limit: in the desktop app, about one export in twenty made soon after another took
 * 6.7 seconds to encode an image that takes 7 ms (measured 2026-12-15, Electron 45), and
 * nothing showed meanwhile. A canvas too large to encode gives `data:,`.
 */
export async function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  const dataUrl = canvas.toDataURL('image/png')
  if (!dataUrl.startsWith(PNG_DATA_URL)) throw new Error('The image could not be encoded')
  const binary = atob(dataUrl.slice(PNG_DATA_URL.length))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: 'image/png' })
}

/** How long a download's object URL is kept: the browser may read it after the click returns. */
const REVOKE_AFTER_MS = 60_000

/** Saves `blob` as a download named `name`. */
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  // In the page while it's clicked: some browsers ignore a click on a detached link.
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS)
}

/**
 * Copies a PNG to the clipboard. It takes the image still being encoded: the write has to
 * start while the click or key press still counts as a user gesture (Safari requires it).
 */
export async function copyPngToClipboard(png: Promise<Blob>, clipboard: Clipboard = navigator.clipboard) {
  if (typeof ClipboardItem === 'undefined' || typeof clipboard?.write !== 'function') {
    // The image is already being encoded; its own failure would be an unhandled rejection.
    png.catch(() => {})
    throw new Error('This browser cannot copy images')
  }
  await clipboard.write([new ClipboardItem({ 'image/png': png })])
}
