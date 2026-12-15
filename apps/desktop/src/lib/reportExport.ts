import type { Attachment, ExportFile, Finding } from '@qa-evidence-toolkit/core'
import { zipSync } from 'fflate'
import type { ReportFile } from './desktopApp'

/**
 * Writing a report out (suite handoff, section 4, "How a report is exported"): `report.md` and
 * each attachment as a file, in a folder `report-YYYY-MM-DD-HHMM/` in the desktop app, or the
 * same files in one `.zip` from a browser. Every image is drawn again as a PNG first, which drops
 * its metadata and turns an SVG into pixels (section 4, "Images in a report").
 */

/** An image drawn again as a PNG. */
export interface PngImage {
  dataUrl: string
  width: number
  height: number
}

export const REPORT_FILE = 'report.md'

const pad = (value: number) => String(value).padStart(2, '0')

/** `report-2026-12-13-1042`: the local date and time, to the minute, as Compare's export names its PNG. */
export function reportFolderName(date: Date): string {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  return `report-${day}-${pad(date.getHours())}${pad(date.getMinutes())}`
}

const IMAGE_EXTENSION = /\.(jpe?g|gif|webp|avif|bmp|svg)$/i

/** An image's name with its extension made `.png`, as it now is. Any other name stays. */
const asPngName = (name: string) => name.replace(IMAGE_EXTENSION, '.png')

/**
 * `draft` with every image drawn again by `encode`, and named for the PNG it now is. Done before the report is redacted and
 * written, so the Markdown names each image as the PNG it now is.
 */
export async function withPngImages(draft: Finding, encode: (dataUrl: string) => Promise<PngImage>): Promise<Finding> {
  const attachments = await Promise.all(
    draft.attachments.map(async (attachment): Promise<Attachment> => {
      if (attachment.kind !== 'screenshot' && attachment.kind !== 'annotated-image') return attachment
      return { ...attachment, name: asPngName(attachment.name), ...(await encode(attachment.dataUrl)) }
    }),
  )
  return { ...draft, attachments }
}

const PNG_PREFIX = 'data:image/png;base64,'

function dataUrlBytes(name: string, dataUrl: string): Uint8Array<ArrayBuffer> {
  if (!dataUrl.startsWith(PNG_PREFIX)) throw new Error(`${name} isn’t a PNG`)
  const binary = atob(dataUrl.slice(PNG_PREFIX.length))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

const utf8 = (text: string) => new TextEncoder().encode(text)

/** The report as files: `report.md` first, then each attachment, named as the Markdown links them. */
export function reportFileList({ markdown, files }: { markdown: string; files: ExportFile[] }): ReportFile[] {
  return [
    { name: REPORT_FILE, bytes: utf8(markdown) },
    ...files.map((file) => ({
      name: file.name,
      bytes: file.kind === 'image' ? dataUrlBytes(file.name, file.dataUrl) : utf8(file.text),
    })),
  ]
}

/** The files in one `.zip`, in a folder named `folder`, so it unzips as the desktop app writes it. */
export function zipReport(folder: string, files: readonly ReportFile[]): Uint8Array<ArrayBuffer> {
  const zipped = zipSync(Object.fromEntries(files.map((file) => [`${folder}/${file.name}`, file.bytes])))
  return new Uint8Array(zipped)
}

/**
 * Draws an image again as a PNG, at its own size: what it was encoded as, and any metadata it
 * carried, are left behind. Needs a real canvas (the browser's, or Electron's), so it's checked
 * end to end, not under jsdom.
 */
export async function encodePng(dataUrl: string): Promise<PngImage> {
  const image = new Image()
  image.src = dataUrl
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const context = canvas.getContext('2d')
  if (!context) throw new Error('The image could not be drawn again')
  context.drawImage(image, 0, 0)
  return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height }
}
