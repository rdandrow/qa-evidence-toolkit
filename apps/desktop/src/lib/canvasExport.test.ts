import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  NOT_EXPORTED_NAME,
  canvasToPng,
  copyPngToClipboard,
  downloadBlob,
  drawStrips,
  exportFileName,
  exportStrips,
  fitsOneCanvas,
  renderAtNativeSize,
  type ExportableStage,
} from './canvasExport'
import { computeLayout } from './layout'

describe('fitsOneCanvas: the largest image a browser can draw', () => {
  it.each([
    [{ width: 16384, height: 16384 }, true],
    [{ width: 16385, height: 16384 }, false],
    [{ width: 65535, height: 1000 }, true],
    [{ width: 65536, height: 1000 }, false],
    [{ width: 1000, height: 65536 }, false],
  ])('%o: %s', (size, fits) => expect(fitsOneCanvas(size)).toBe(fits))
})

describe('exportFileName', () => {
  it('names the file after the local date and time, to the minute', () => {
    expect(exportFileName(new Date(2026, 11, 8, 14, 30, 59))).toBe('comparison-2026-12-08-1430.png')
  })

  it('pads single-digit months, days, hours and minutes', () => {
    expect(exportFileName(new Date(2027, 0, 2, 3, 4))).toBe('comparison-2027-01-02-0304.png')
  })
})

/** A stand-in for a Konva Stage: records what it was asked to do, in order. */
function fakeStage(scale = 0.5) {
  const log: string[] = []
  const node = (name: string) => {
    let visible = true
    return {
      visible: (value?: boolean) => {
        if (value === undefined) return visible
        visible = value
        log.push(`${name} ${value ? 'shown' : 'hidden'}`)
        return undefined
      },
    }
  }
  const handles = node('handles')
  const draft = node('draft')
  let current = { x: scale, y: scale }
  const canvas = {} as HTMLCanvasElement
  const stage = {
    find: vi.fn((selector: string) => {
      if (selector === 'Transformer') return [handles]
      if (selector === `.${NOT_EXPORTED_NAME}`) return [draft]
      return []
    }),
    scale: (value?: { x: number; y: number }) => {
      if (value === undefined) return current
      current = value
      log.push(`scale ${value.x}`)
      return undefined
    },
    toCanvas: vi.fn((config: unknown) => {
      log.push(`render ${JSON.stringify(config)} handles=${String(handles.visible())} draft=${String(draft.visible())}`)
      return canvas
    }),
  }
  return { stage: stage as unknown as ExportableStage, log, canvas, toCanvas: stage.toCanvas }
}

describe('renderAtNativeSize', () => {
  it('renders the whole canvas at scale 1 and its exact size, without handles or drafts', () => {
    const { stage, log, canvas } = fakeStage(0.772)

    const result = renderAtNativeSize(stage, { width: 1804, height: 560 })

    expect(result).toBe(canvas)
    expect(log).toEqual([
      'handles hidden',
      'draft hidden',
      'scale 1',
      'render {"x":0,"y":0,"width":1804,"height":560,"pixelRatio":1} handles=false draft=false',
      'scale 0.772',
      'handles shown',
      'draft shown',
    ])
  })

  it('leaves a node that was already hidden hidden', () => {
    const { stage, log } = fakeStage()
    const [handles] = (stage.find('Transformer') as unknown as { visible: (v?: boolean) => unknown }[])
    handles.visible(false)
    log.length = 0

    renderAtNativeSize(stage, { width: 10, height: 10 })

    expect(log).not.toContain('handles shown')
  })

  it('puts the stage back even when rendering fails', () => {
    const { stage, log, toCanvas } = fakeStage(0.5)
    toCanvas.mockImplementation(() => {
      throw new Error('out of memory')
    })

    expect(() => renderAtNativeSize(stage, { width: 10, height: 10 })).toThrow('out of memory')
    expect(log.slice(-3)).toEqual(['scale 0.5', 'handles shown', 'draft shown'])
  })
})

describe('exportStrips', () => {
  const image = { width: 100, height: 50 }
  const strips = (images: ((typeof image) | null)[]) =>
    exportStrips(
      computeLayout(images, 'match-height', { gap: 10 }),
      computeLayout(images.filter(Boolean), 'match-height', { gap: 10 }),
    )

  it('is the whole canvas when no image is missing', () => {
    expect(strips([image, image])).toEqual([{ from: 0, to: 0, width: 210 }])
  })

  it('leaves an empty panel out wherever it is, and closes the gap', () => {
    expect(strips([null, image])).toEqual([{ from: 110, to: 0, width: 100 }])
    expect(strips([image, null])).toEqual([{ from: 0, to: 0, width: 100 }])
    expect(strips([image, null, image])).toEqual([
      { from: 0, to: 0, width: 100 },
      { from: 220, to: 110, width: 100 },
    ])
  })

  it('keeps neighbouring images in one piece, so what is drawn across their gap stays', () => {
    expect(strips([null, image, image, null])).toEqual([{ from: 110, to: 0, width: 210 }])
  })
})

describe('drawStrips', () => {
  afterEach(() => vi.restoreAllMocks())

  it('copies each column to its place, on white, in a canvas of exactly the given size', () => {
    const calls: unknown[][] = []
    const context = {
      fillStyle: '',
      fillRect: (...args: number[]) => calls.push(['fill', context.fillStyle, ...args]),
      drawImage: (...args: unknown[]) => calls.push(['draw', ...args]),
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)
    const columns = [
      { from: 0, to: 0, width: 100 },
      { from: 220, to: 110, width: 100 },
    ]

    // Each column is drawn by itself, so the parts between them never need canvas space.
    const result = drawStrips((x, width) => `${width} from ${x}` as unknown as HTMLCanvasElement, columns, {
      width: 210,
      height: 50,
    })

    expect([result.width, result.height]).toEqual([210, 50])
    expect(calls).toEqual([
      ['fill', '#ffffff', 0, 0, 210, 50],
      ['draw', '100 from 0', 0, 0],
      ['draw', '100 from 220', 110, 0],
    ])
  })
})

describe('canvasToPng', () => {
  // The first bytes of any PNG, and what a canvas gives as a data URL for them.
  const PNG_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff]
  const dataUrl = `data:image/png;base64,${btoa(String.fromCharCode(...PNG_BYTES))}`

  it('encodes the canvas as a PNG, byte for byte', async () => {
    const toDataURL = vi.fn(() => dataUrl)

    const png = await canvasToPng({ toDataURL } as unknown as HTMLCanvasElement)

    expect(toDataURL).toHaveBeenCalledWith('image/png')
    expect(png.type).toBe('image/png')
    expect([...new Uint8Array(await png.arrayBuffer())]).toEqual(PNG_BYTES)
  })

  it('never waits on toBlob, which can sit for seconds before it encodes', async () => {
    const toBlob = vi.fn()

    await canvasToPng({ toBlob, toDataURL: () => dataUrl } as unknown as HTMLCanvasElement)

    expect(toBlob).not.toHaveBeenCalled()
  })

  it.each([['data:,'], ['data:image/jpeg;base64,AAAA']])('rejects when the browser could not encode it (%s)', async (given) => {
    await expect(canvasToPng({ toDataURL: () => given } as unknown as HTMLCanvasElement)).rejects.toThrow(
      'The image could not be encoded',
    )
  })

  it('rejects, and does not throw, when encoding throws', async () => {
    const toDataURL = () => {
      throw new Error('out of memory')
    }

    await expect(canvasToPng({ toDataURL } as unknown as HTMLCanvasElement)).rejects.toThrow('out of memory')
  })
})

describe('downloadBlob', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('downloads the blob under the given name, then lets go of its URL', () => {
    const blob = new Blob(['png'], { type: 'image/png' })
    const createObjectURL = vi.fn(() => 'blob:export')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL })
    const clicked: HTMLAnchorElement[] = []

    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this)
      connectedWhenClicked = this.isConnected
    })
    let connectedWhenClicked = false
    vi.useFakeTimers()

    downloadBlob(blob, 'comparison.png')

    expect(createObjectURL).toHaveBeenCalledWith(blob)
    expect(clicked).toHaveLength(1)
    expect(clicked[0].download).toBe('comparison.png')
    expect(clicked[0].getAttribute('href')).toBe('blob:export')
    // In the page while clicked (some browsers ignore a click on a detached link), gone after.
    expect(connectedWhenClicked).toBe(true)
    expect(clicked[0].isConnected).toBe(false)
    // The browser may read the URL after click() returns, so it's revoked later, not at once.
    expect(revokeObjectURL).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:export')
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
})

describe('copyPngToClipboard', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('writes one PNG item, handing the clipboard the pending image', async () => {
    const items: unknown[] = []
    class FakeClipboardItem {
      readonly data: Record<string, Promise<Blob>>
      constructor(data: Record<string, Promise<Blob>>) {
        this.data = data
      }
    }
    vi.stubGlobal('ClipboardItem', FakeClipboardItem)
    const write = vi.fn(async (written: unknown[]) => {
      items.push(...written)
    })
    const png = Promise.resolve(new Blob(['png'], { type: 'image/png' }))

    await copyPngToClipboard(png, { write } as unknown as Clipboard)

    expect(items).toHaveLength(1)
    // The promise itself, not the blob: the write must start while the click still counts
    // as a user gesture, before the image is encoded.
    expect((items[0] as FakeClipboardItem).data).toEqual({ 'image/png': png })
    expect((items[0] as FakeClipboardItem).data['image/png']).toBe(png)
  })

  it('handles the pending image when it cannot copy, so its failure is not left unhandled', async () => {
    vi.stubGlobal('ClipboardItem', undefined)
    const png = Promise.reject(new Error('The image could not be encoded'))
    const unhandled = vi.fn()
    // Vitest runs in Node, where an unhandled rejection is reported on `process` (the app's
    // types don't include Node's, so it's reached through globalThis).
    type Listener = (reason: unknown) => void
    const node = (globalThis as unknown as { process: { on: (e: string, f: Listener) => void; off: (e: string, f: Listener) => void } }).process
    node.on('unhandledRejection', unhandled)

    await expect(copyPngToClipboard(png, {} as Clipboard)).rejects.toThrow('This browser cannot copy images')
    await new Promise((resolve) => setTimeout(resolve, 0))

    node.off('unhandledRejection', unhandled)
    expect(unhandled).not.toHaveBeenCalled()
  })

  it('rejects when the clipboard cannot take images', async () => {
    vi.stubGlobal('ClipboardItem', undefined)
    const png = Promise.resolve(new Blob())

    await expect(copyPngToClipboard(png, {} as Clipboard)).rejects.toThrow(
      'This browser cannot copy images',
    )
  })
})
