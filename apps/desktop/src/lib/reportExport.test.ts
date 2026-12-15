import type { Finding } from '@qa-evidence-toolkit/core'
import { unzipSync } from 'fflate'
import { describe, expect, it, vi } from 'vitest'
import { blankReport, reportPreview } from './report'
import { reportFileList, reportFolderName, withPngImages, zipReport, type PngImage } from './reportExport'

const now = new Date('2026-12-13T10:42:00.000Z')
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes)

// "PNG" signature bytes, base64: what the encoder below hands back.
const PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgo='
const PNG_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

function report(overrides: Partial<Finding> = {}): Finding {
  return {
    ...blankReport('report-1', now),
    title: 'Save fails for qa@example.test',
    attachments: [
      { kind: 'screenshot', name: 'Build 1.3', dataUrl: 'data:image/jpeg;base64,/9j/4AAQ', width: 900, height: 560 },
      { kind: 'annotated-image', name: 'diagram.svg', dataUrl: 'data:image/svg+xml;base64,PHN2Zz4=', width: 300, height: 150 },
      { kind: 'log', name: 'console.log', text: 'boom for qa@example.test' },
      { kind: 'trace-link', name: 'CI trace', url: 'https://ci.example.test/trace/1' },
    ],
    ...overrides,
  }
}

const encode = vi.fn(
  (_dataUrl: string): Promise<PngImage> => Promise.resolve({ dataUrl: PNG_DATA_URL, width: 640, height: 400 }),
)

describe('reportFolderName', () => {
  it('is the local date and time, to the minute', () => {
    expect(reportFolderName(new Date(2026, 11, 3, 9, 5))).toBe('report-2026-12-03-0905')
  })
})

describe('withPngImages', () => {
  it('draws every image again as a PNG, at the size it decoded to, and leaves the rest', async () => {
    const draft = report()
    const png = await withPngImages(draft, encode)

    expect(encode.mock.calls.map(([url]) => url)).toEqual(['data:image/jpeg;base64,/9j/4AAQ', 'data:image/svg+xml;base64,PHN2Zz4='])
    expect(png.attachments.slice(0, 2)).toEqual([
      { kind: 'screenshot', name: 'Build 1.3', dataUrl: PNG_DATA_URL, width: 640, height: 400 },
      { kind: 'annotated-image', name: 'diagram.png', dataUrl: PNG_DATA_URL, width: 640, height: 400 },
    ])
    expect(png.attachments.slice(2)).toEqual(draft.attachments.slice(2))
    expect(draft.attachments[0]).toMatchObject({ dataUrl: 'data:image/jpeg;base64,/9j/4AAQ' })
  })

  it('names an image for the PNG it now is, and leaves a name without an image’s extension', async () => {
    const named = (name: string) =>
      report({ attachments: [{ kind: 'screenshot', name, dataUrl: 'data:image/gif;base64,R0lG', width: 1, height: 1 }] })
    const name = async (given: string) => (await withPngImages(named(given), encode)).attachments[0].name

    expect(await name('photo.JPEG')).toBe('photo.png')
    expect(await name('anim.gif')).toBe('anim.png')
    expect(await name('expected.png')).toBe('expected.png')
    expect(await name('Build 1.3')).toBe('Build 1.3')
    expect(await name('notes.txt')).toBe('notes.txt')
  })

  it('names each image as a PNG in the report, so the links match the files', async () => {
    const { markdown, files } = reportPreview(await withPngImages(report(), encode))

    expect(files.map((file) => file.name)).toEqual(['Build 1.3.png', 'diagram.png', 'console.log'])
    expect(markdown).toContain('[Build 1.3.png](Build%201.3.png)')
    expect(markdown).toContain('[diagram.png](diagram.png)')
  })
})

describe('reportFileList', () => {
  it('is report.md first, then each attachment as bytes, the images as PNG', async () => {
    const files = reportFileList(reportPreview(await withPngImages(report(), encode)))

    expect(files.map((file) => file.name)).toEqual(['report.md', 'Build 1.3.png', 'diagram.png', 'console.log'])
    expect(text(files[0].bytes)).toMatch(/^# Save fails for \[REDACTED:email-1\]\n/)
    expect([...files[1].bytes]).toEqual(PNG_BYTES)
    expect(text(files[3].bytes)).toBe('boom for [REDACTED:email-1]')
  })

  it('refuses an image that isn’t a PNG: every image is drawn again first', () => {
    expect(() => reportFileList(reportPreview(report()))).toThrow('Build 1.3.jpg isn’t a PNG')
  })
})

describe('zipReport', () => {
  it('puts every file in one folder named for the report', async () => {
    const files = reportFileList(reportPreview(await withPngImages(report(), encode)))
    const zip = unzipSync(zipReport('report-2026-12-13-1042', files))

    expect(Object.keys(zip)).toEqual([
      'report-2026-12-13-1042/report.md',
      'report-2026-12-13-1042/Build 1.3.png',
      'report-2026-12-13-1042/diagram.png',
      'report-2026-12-13-1042/console.log',
    ])
    expect(text(zip['report-2026-12-13-1042/report.md'])).toBe(text(files[0].bytes))
    expect([...zip['report-2026-12-13-1042/Build 1.3.png']]).toEqual(PNG_BYTES)
  })
})
