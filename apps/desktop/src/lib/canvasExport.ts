import type Konva from 'konva'

/**
 * Exporting the comparison as a PNG (suite handoff, section 7.1). The image is the
 * composite canvas at its native size, the size `computeLayout` gives, not the scaled
 * copy on screen: annotations and labels are stored and drawn in those pixels.
 */

/** Konva name for nodes that show on screen but aren't part of the image (a draft being drawn). */
export const NOT_EXPORTED_NAME = 'not-exported'

/** The parts of a Konva Stage an export uses. */
export type ExportableStage = Pick<Konva.Stage, 'find' | 'scale' | 'toCanvas'>

export interface CanvasSize {
  width: number
  height: number
}

const pad = (value: number) => String(value).padStart(2, '0')

/** `comparison-2026-12-08-1430.png`: the local date and time, to the minute. */
export function exportFileName(date: Date): string {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  return `comparison-${day}-${pad(date.getHours())}${pad(date.getMinutes())}.png`
}

/**
 * Draws the stage at scale 1 into a canvas of exactly `size`, leaving out the resize
 * handles and anything named `NOT_EXPORTED_NAME`, then puts the stage back as it was.
 *
 * Scaling the displayed Stage back up isn't enough: its size is floored for display, so
 * the result could be a pixel short. Konva draws on the next animation frame, and all of
 * this runs in one task, so the screen never shows the stage at scale 1 or without its
 * handles.
 */
export function renderAtNativeSize(stage: ExportableStage, size: CanvasSize): HTMLCanvasElement {
  const hidden = [...stage.find('Transformer'), ...stage.find(`.${NOT_EXPORTED_NAME}`)].filter((node) =>
    node.visible(),
  )
  const scale = stage.scale()
  hidden.forEach((node) => node.visible(false))
  try {
    stage.scale({ x: 1, y: 1 })
    return stage.toCanvas({ x: 0, y: 0, width: size.width, height: size.height, pixelRatio: 1 })
  } finally {
    stage.scale(scale)
    hidden.forEach((node) => node.visible(true))
  }
}

/** The canvas as a PNG. */
export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('The image could not be encoded'))
    }, 'image/png')
  })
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
