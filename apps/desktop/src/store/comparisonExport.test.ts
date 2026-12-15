import { validateFinding } from '@qa-evidence-toolkit/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { drawStrips, type ExportableStage } from '../lib/canvasExport'
import { ANNOTATION_NAME } from '../lib/annotationTools'
import { computeLayout } from '../lib/layout'
import { useAnnotationsStore } from './annotations'
import {
  comparisonFindingStub,
  copyComparison,
  markupLeftOut,
  renderComparison,
  saveComparison,
  setExportStage,
} from './comparisonExport'
import { useActiveSlotStore } from './activeSlot'
import { useImageSlotsStore } from './imageSlots'
import { useLayoutModeStore } from './layoutMode'
import { DEFAULT_LABELS, useSlotLabelsStore } from './slotLabels'
import { useTextEditorStore } from './textEditor'
import { hasUnexportedWork, markExported } from './unexportedWork'
import { fakeDesktopApp } from '../test/fakeDesktopApp'

// Cutting out the empty panels draws on a real canvas, which jsdom lacks: canvasExport.test.ts
// covers it, and the pixels are checked end to end.
vi.mock('../lib/canvasExport', async (original) => ({
  ...(await original<typeof import('../lib/canvasExport')>()),
  drawStrips: vi.fn((draw: (x: number, width: number) => HTMLCanvasElement, strips: { from: number; width: number }[]) =>
    strips.map(({ from, width }) => draw(from, width))[0],
  ),
}))

const expected = { name: 'expected.png', dataUrl: 'data:image/png;base64,aaa', width: 900, height: 560 }
const actual = { name: 'actual.png', dataUrl: 'data:image/png;base64,bbb', width: 450, height: 560 }
// The canvas's PNG, as a data URL: its bytes spell "png".
const PNG_DATA_URL = 'data:image/png;base64,cG5n'
/** What a PNG that went out holds, as text. */
const textOf = async (blob: Blob) => new TextDecoder().decode(await blob.arrayBuffer())

/** A stand-in Stage whose render records what the app looked like at that moment. */
function fakeStage(drawn: { x: number; width: number }[] = []) {
  const canvas = { toDataURL: () => PNG_DATA_URL } as unknown as HTMLCanvasElement
  const seen: { size: unknown; editorOpen: boolean; annotations: number }[] = []
  const stage = {
    find: (selector: string) =>
      selector === `.${ANNOTATION_NAME}` ? drawn.map((extent) => ({ getClientRect: () => extent, getStage: () => null })) : [],
    scale: (value?: unknown) => (value === undefined ? { x: 0.5, y: 0.5 } : undefined),
    toCanvas: (config: { width: number; height: number }) => {
      seen.push({
        size: { width: config.width, height: config.height },
        editorOpen: useTextEditorStore.getState().editing !== null,
        annotations: useAnnotationsStore.getState().annotations.length,
      })
      return canvas
    },
  } as unknown as ExportableStage
  return { stage, seen }
}

const layout = () =>
  computeLayout([expected, actual], 'match-height', { labels: ['Expected', 'Actual'] })

describe('comparison export', () => {
  beforeEach(() => {
    useImageSlotsStore.setState({ slots: { A: expected, B: actual } })
    useLayoutModeStore.setState({ mode: 'match-height' })
    useSlotLabelsStore.setState({ labels: { ...DEFAULT_LABELS, A: 'Expected', B: 'Actual' } })
    useAnnotationsStore.setState({ annotations: [], selectedId: null })
    useTextEditorStore.setState({ editing: null, draft: '' })
    useActiveSlotStore.setState({ active: null, loading: [] })
    vi.mocked(drawStrips).mockClear()
  })

  afterEach(() => {
    setExportStage(null)
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  describe('renderComparison', () => {
    it("renders the registered stage at the layout's canvas size", () => {
      const { stage, seen } = fakeStage()
      setExportStage(stage)

      expect(renderComparison()).not.toBeNull()
      expect(seen).toEqual([{ size: layout().canvas, editorOpen: false, annotations: 0 }])
    })

    it('commits an open text edit first, because text being edited is hidden on the stage', () => {
      const { stage, seen } = fakeStage()
      setExportStage(stage)
      useTextEditorStore.setState({ editing: { id: null, at: { x: 40, y: 50 } }, draft: 'Moved' })

      renderComparison()

      expect(seen).toEqual([{ size: layout().canvas, editorOpen: false, annotations: 1 }])
      expect(useAnnotationsStore.getState().annotations[0]).toMatchObject({ kind: 'text', text: 'Moved' })
    })

    it('gives nothing while there is no canvas: no stage, or no image', () => {
      expect(renderComparison()).toBeNull()

      const { stage, seen } = fakeStage()
      setExportStage(stage)
      useImageSlotsStore.setState({ slots: { A: null, B: null } })

      expect(renderComparison()).toBeNull()
      expect(seen).toEqual([])
    })

    it('draws only the images, leaving out the panels of missing ones', () => {
      const { stage, seen } = fakeStage()
      setExportStage(stage)
      useImageSlotsStore.setState({ slots: { A: expected, B: null, C: actual } })

      const exported = renderComparison()

      const without = computeLayout([expected, actual], 'match-height', { labels: ['Expected', 'Image 3'] })
      expect(exported?.size).toEqual(without.canvas)
      expect(vi.mocked(drawStrips).mock.calls[0].slice(1)).toEqual([
        [
          { from: 0, to: 0, width: 900 },
          { from: 1808, to: 904, width: 450 },
        ],
        without.canvas,
      ])
      expect(seen.map(({ size }) => size)).toEqual([
        { width: 900, height: without.canvas.height },
        { width: 450, height: without.canvas.height },
      ])
    })

    describe('an image larger than a browser can draw', () => {
      const capture = (name: string, width: number, height: number) => ({
        name,
        dataUrl: `data:image/png;base64,${name}`,
        width,
        height,
      })

      it('is refused, naming the modes that fit', () => {
        const { stage, seen } = fakeStage()
        setExportStage(stage)
        useLayoutModeStore.setState({ mode: 'stretch' })
        useImageSlotsStore.setState({ slots: { A: capture('tall', 2000, 30_000), B: capture('wide', 6000, 1000) } })

        expect(() => renderComparison()).toThrow(/^12004 × \d+ pixels is too large an image\. Try Match height or Match width\.$/)
        expect(seen).toEqual([])
      })

      it('is refused without naming a mode when none fits', () => {
        setExportStage(fakeStage().stage)
        useImageSlotsStore.setState({ slots: { A: capture('a', 2560, 60_000), B: capture('b', 2560, 60_000) } })

        expect(() => renderComparison()).toThrow(/too large an image\. Try fewer or smaller images\.$/)
      })

      it('does not count the panels of missing images', () => {
        setExportStage(fakeStage().stage)
        useImageSlotsStore.setState({ slots: { A: capture('a', 2560, 60_000), B: null } })

        expect(renderComparison()?.size.width).toBe(2560)
      })
    })

    it('exports the stage as drawn when no image is missing', () => {
      setExportStage(fakeStage().stage)

      renderComparison()

      expect(drawStrips).not.toHaveBeenCalled()
    })
  })

  describe('saveComparison', () => {
    it('downloads the PNG under a dated name, and returns the name', async () => {
      const { stage } = fakeStage()
      setExportStage(stage)
      const createObjectURL = vi.fn((_blob: Blob) => 'blob:export')
      vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL: vi.fn() })
      const downloads: string[] = []
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        downloads.push(this.download)
      })

      const name = await saveComparison(new Date(2026, 11, 8, 14, 30))

      expect(name).toBe('comparison-2026-12-08-1430.png')
      expect(downloads).toEqual(['comparison-2026-12-08-1430.png'])
      const [[png]] = createObjectURL.mock.calls
      expect(png.type).toBe('image/png')
      expect(await textOf(png)).toBe('png')
    })

    describe('in the desktop app', () => {
      it('saves where the dialog says, and returns the name it was saved under', async () => {
        setExportStage(fakeStage().stage)
        const app = fakeDesktopApp()
        app.saveImage.mockResolvedValue({ status: 'saved', name: 'bug-12.png' })

        await expect(saveComparison(new Date(2026, 11, 8, 14, 30))).resolves.toBe('bug-12.png')

        const [name, bytes] = app.saveImage.mock.calls[0]
        expect(name).toBe('comparison-2026-12-08-1430.png')
        expect(new TextDecoder().decode(bytes)).toBe('png')
      })

      it('returns null when the dialog is cancelled', async () => {
        setExportStage(fakeStage().stage)
        fakeDesktopApp()
        await expect(saveComparison()).resolves.toBeNull()
      })

      it('rejects with the reason when the file cannot be written', async () => {
        setExportStage(fakeStage().stage)
        fakeDesktopApp().saveImage.mockResolvedValue({ status: 'failed', reason: 'The disk is full' })
        await expect(saveComparison()).rejects.toThrow('The disk is full')
      })
    })

    it('rejects when there is nothing to export', async () => {
      await expect(saveComparison()).rejects.toThrow('There is no comparison to export yet')
    })
  })

  it('says an image is still loading, rather than exporting without it', async () => {
    const { stage, seen } = fakeStage()
    setExportStage(stage)
    useImageSlotsStore.setState({ slots: { A: expected, B: null } })
    useActiveSlotStore.setState({ loading: ['B'] })

    await expect(saveComparison()).rejects.toThrow('An image is still loading')
    await expect(copyComparison()).rejects.toThrow('An image is still loading')
    expect(comparisonFindingStub()).toBeNull()
    expect(seen).toEqual([])
  })

  describe('what counts as exported', () => {
    it('is the comparison as it was drawn, once it is saved or copied', async () => {
      setExportStage(fakeStage().stage)
      const app = fakeDesktopApp()
      markExported(null)

      await saveComparison() // cancelled
      expect(hasUnexportedWork()).toBe(true)

      app.saveImage.mockResolvedValue({ status: 'failed', reason: 'The disk is full' })
      await expect(saveComparison()).rejects.toThrow('The disk is full')
      expect(hasUnexportedWork()).toBe(true)

      app.saveImage.mockResolvedValue({ status: 'saved', name: 'a.png' })
      await saveComparison()
      expect(hasUnexportedWork()).toBe(false)

      useLayoutModeStore.getState().setMode('fit')
      const write = vi.fn<(items: ClipboardItem[]) => Promise<void>>(() => Promise.resolve())
      vi.stubGlobal('ClipboardItem', vi.fn())
      await copyComparison({ write } as unknown as Clipboard)
      expect(hasUnexportedWork()).toBe(false)
      vi.unstubAllGlobals()
    })
  })

  it('does not count as exported while it left markup out', async () => {
    useImageSlotsStore.setState({ slots: { A: expected, B: null } })
    setExportStage(fakeStage([{ x: 800, width: 200 }]).stage)
    fakeDesktopApp().saveImage.mockResolvedValue({ status: 'saved', name: 'a.png' })
    markExported(null)

    await saveComparison()

    expect(hasUnexportedWork()).toBe(true)
  })

  describe('markupLeftOut', () => {
    // Where Konva drew it: text has no width anywhere else.
    const runsOntoActual = { x: 800, width: 200 }

    it('is true only for markup drawn over an empty panel', () => {
      setExportStage(fakeStage([runsOntoActual]).stage)
      expect(markupLeftOut()).toBe(false)

      useImageSlotsStore.setState({ slots: { A: expected, B: null } })
      expect(markupLeftOut()).toBe(true)

      setExportStage(fakeStage([{ x: 10, width: 200 }]).stage)
      expect(markupLeftOut()).toBe(false)
    })

    it('is false while there is no canvas', () => {
      expect(markupLeftOut()).toBe(false)

      setExportStage(fakeStage([runsOntoActual]).stage)
      useImageSlotsStore.setState({ slots: { A: null, B: null } })
      expect(markupLeftOut()).toBe(false)
    })
  })

  describe('copyComparison', () => {
    it('puts the PNG on the clipboard', async () => {
      const { stage } = fakeStage()
      setExportStage(stage)
      class FakeClipboardItem {
        readonly data: Record<string, Promise<Blob>>
        constructor(data: Record<string, Promise<Blob>>) {
          this.data = data
        }
      }
      vi.stubGlobal('ClipboardItem', FakeClipboardItem)
      const written: FakeClipboardItem[] = []
      const write = vi.fn(async (items: FakeClipboardItem[]) => {
        written.push(...items)
      })

      await copyComparison({ write } as unknown as Clipboard)

      expect(written).toHaveLength(1)
      const png = await written[0].data['image/png']
      expect(png.type).toBe('image/png')
      expect(await textOf(png)).toBe('png')
    })

    it('rejects when there is nothing to copy', async () => {
      await expect(copyComparison()).rejects.toThrow('There is no comparison to export yet')
    })
  })

  describe('comparisonFindingStub', () => {
    it('builds a valid finding from the images, their labels and the exported comparison', () => {
      const { stage } = fakeStage()
      setExportStage(stage)
      useSlotLabelsStore.setState({ labels: { ...DEFAULT_LABELS, A: 'Build 1.2', B: 'Build 1.3' } })
      const now = new Date('2026-12-08T14:30:00Z')

      const finding = comparisonFindingStub(now, 'finding-1')

      expect(finding).toMatchObject({ id: 'finding-1', title: 'Build 1.2 vs Build 1.3' })
      const canvas = computeLayout([expected, actual], 'match-height', {
        labels: ['Build 1.2', 'Build 1.3'],
      }).canvas
      expect(finding?.attachments.map((a) => a.kind)).toEqual(['screenshot', 'screenshot', 'annotated-image'])
      expect(finding?.attachments[2]).toMatchObject({ dataUrl: PNG_DATA_URL, ...canvas })
      expect(validateFinding(finding)).toEqual({ ok: true, finding })
    })

    it('names a blank label after its slot, so the title is never blank', () => {
      setExportStage(fakeStage().stage)
      useSlotLabelsStore.setState({ labels: { ...DEFAULT_LABELS, A: ' ', B: 'Build 1.3' } })

      expect(comparisonFindingStub(new Date(), 'finding-1')?.title).toBe('Expected vs Build 1.3')
    })

    it('covers every loaded image, and no missing one', () => {
      setExportStage(fakeStage().stage)
      useImageSlotsStore.setState({ slots: { A: expected, B: null, C: actual } })

      const finding = comparisonFindingStub(new Date(), 'finding-1')

      expect(finding?.title).toBe('Expected vs Image 3')
      expect(finding?.attachments.map((a) => a.name).slice(0, 2)).toEqual(['expected.png', 'actual.png'])
      expect(finding?.attachments[2]).toMatchObject(
        computeLayout([expected, actual], 'match-height', { labels: ['Expected', 'Image 3'] }).canvas,
      )
      expect(validateFinding(finding).ok).toBe(true)
    })

    it('gives nothing while there is no canvas', () => {
      expect(comparisonFindingStub(new Date(), 'finding-1')).toBeNull()
    })
  })
})
