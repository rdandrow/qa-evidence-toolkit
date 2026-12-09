import { validateFinding } from '@qa-evidence-toolkit/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExportableStage } from '../lib/canvasExport'
import { computeLayout } from '../lib/layout'
import { useAnnotationsStore } from './annotations'
import {
  comparisonFindingStub,
  copyComparison,
  renderComparison,
  saveComparison,
  setExportStage,
} from './comparisonExport'
import { useImageSlotsStore } from './imageSlots'
import { useLayoutModeStore } from './layoutMode'
import { useSlotLabelsStore } from './slotLabels'
import { useTextEditorStore } from './textEditor'

const expected = { name: 'expected.png', dataUrl: 'data:image/png;base64,aaa', width: 900, height: 560 }
const actual = { name: 'actual.png', dataUrl: 'data:image/png;base64,bbb', width: 450, height: 560 }
const PNG_DATA_URL = 'data:image/png;base64,cG5n'

/** A stand-in Stage whose render records what the app looked like at that moment. */
function fakeStage() {
  const png = new Blob(['png'], { type: 'image/png' })
  const canvas = {
    toBlob: (done: BlobCallback) => done(png),
    toDataURL: () => PNG_DATA_URL,
  } as unknown as HTMLCanvasElement
  const seen: { size: unknown; editorOpen: boolean; annotations: number }[] = []
  const stage = {
    find: () => [],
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
  return { stage, seen, png }
}

const layout = () =>
  computeLayout(expected, actual, 'match-height', { labels: { a: 'Expected', b: 'Actual' } })

describe('comparison export', () => {
  beforeEach(() => {
    useImageSlotsStore.setState({ slots: { A: expected, B: actual } })
    useLayoutModeStore.setState({ mode: 'match-height' })
    useSlotLabelsStore.setState({ labels: { A: 'Expected', B: 'Actual' } })
    useAnnotationsStore.setState({ annotations: [], selectedId: null })
    useTextEditorStore.setState({ editing: null, draft: '' })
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

    it('gives nothing while there is no canvas: no stage, or an image missing', () => {
      expect(renderComparison()).toBeNull()

      const { stage, seen } = fakeStage()
      setExportStage(stage)
      useImageSlotsStore.setState({ slots: { A: expected, B: null } })

      expect(renderComparison()).toBeNull()
      expect(seen).toEqual([])
    })
  })

  describe('saveComparison', () => {
    it('downloads the PNG under a dated name, and returns the name', async () => {
      const { stage, png } = fakeStage()
      setExportStage(stage)
      const createObjectURL = vi.fn(() => 'blob:export')
      vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL: vi.fn() })
      const downloads: string[] = []
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        downloads.push(this.download)
      })

      const name = await saveComparison(new Date(2026, 11, 8, 14, 30))

      expect(name).toBe('comparison-2026-12-08-1430.png')
      expect(downloads).toEqual(['comparison-2026-12-08-1430.png'])
      expect(createObjectURL).toHaveBeenCalledWith(png)
    })

    it('rejects when there is nothing to export', async () => {
      await expect(saveComparison()).rejects.toThrow('There is no comparison to export yet')
    })
  })

  describe('copyComparison', () => {
    it('puts the PNG on the clipboard', async () => {
      const { stage, png } = fakeStage()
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
      await expect(written[0].data['image/png']).resolves.toBe(png)
    })

    it('rejects when there is nothing to copy', async () => {
      await expect(copyComparison()).rejects.toThrow('There is no comparison to export yet')
    })
  })

  describe('comparisonFindingStub', () => {
    it('builds a valid finding from the images, their labels and the exported comparison', () => {
      const { stage } = fakeStage()
      setExportStage(stage)
      useSlotLabelsStore.setState({ labels: { A: 'Build 1.2', B: 'Build 1.3' } })
      const now = new Date('2026-12-08T14:30:00Z')

      const finding = comparisonFindingStub(now, 'finding-1')

      expect(finding).toMatchObject({ id: 'finding-1', title: 'Build 1.2 vs Build 1.3' })
      const canvas = computeLayout(expected, actual, 'match-height', {
        labels: { a: 'Build 1.2', b: 'Build 1.3' },
      }).canvas
      expect(finding?.attachments.map((a) => a.kind)).toEqual(['screenshot', 'screenshot', 'annotated-image'])
      expect(finding?.attachments[2]).toMatchObject({ dataUrl: PNG_DATA_URL, ...canvas })
      expect(validateFinding(finding)).toEqual({ ok: true, finding })
    })

    it('names a blank label after its slot, so the title is never blank', () => {
      setExportStage(fakeStage().stage)
      useSlotLabelsStore.setState({ labels: { A: ' ', B: 'Build 1.3' } })

      expect(comparisonFindingStub(new Date(), 'finding-1')?.title).toBe('Expected vs Build 1.3')
    })

    it('gives nothing while there is no canvas', () => {
      expect(comparisonFindingStub(new Date(), 'finding-1')).toBeNull()
    })
  })
})
