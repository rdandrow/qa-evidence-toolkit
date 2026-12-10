import type { Finding } from '@qa-evidence-toolkit/core'
import { KonvaRenderer } from 'react-konva'
import {
  canvasToPng,
  copyPngToClipboard,
  downloadBlob,
  drawStrips,
  exportFileName,
  exportStrips,
  renderAtNativeSize,
  type CanvasSize,
  type ExportableStage,
} from '../lib/canvasExport'
import { onEmptyPanel } from '../lib/annotationPlacement'
import { buildFindingStub } from '../lib/finding'
import { layoutSlots, loadedSlots, slotIds } from '../lib/slots'
import { useActiveSlotStore } from './activeSlot'
import { currentPlacements } from './annotationLayoutSync'
import { useAnnotationsStore } from './annotations'
import { currentLayout } from './currentLayout'
import { useImageSlotsStore } from './imageSlots'
import { useLayoutModeStore } from './layoutMode'
import { DEFAULT_LABELS, useSlotLabelsStore } from './slotLabels'
import { useTextEditorStore } from './textEditor'

/**
 * Export, copy and the finding stub: each one draws the comparison as it is now, from the
 * Stage `ComparisonCanvas` registers. The Stage is a DOM handle, so it's kept here and
 * never in a store's state.
 */
let exportStage: ExportableStage | null = null

/** Called by `ComparisonCanvas` when its Stage mounts (and with null when it unmounts). */
export function setExportStage(stage: ExportableStage | null) {
  exportStage = stage
}

/**
 * The comparison drawn at its native size, or null when there's no canvas. The empty panels
 * of missing images are left out, as if their slots weren't there. An open text
 * edit is committed first: text being edited is hidden on the Stage.
 *
 * The annotation layer subscribes to the stores itself, under react-konva's own React
 * renderer, which applies a store change in a microtask. `react-dom`'s `flushSync` doesn't
 * reach it (the export then missed the text, found by the e2e pixel check):
 * `KonvaRenderer.flushSyncFromReconciler` is the same flush for react-konva's roots.
 */
export function renderComparison(): { canvas: HTMLCanvasElement; size: CanvasSize } | null {
  KonvaRenderer.flushSyncFromReconciler(() => useTextEditorStore.getState().commit())
  const shown = currentLayout()?.layout
  const exported = layoutSlots(
    loadedSlots(useImageSlotsStore.getState().slots),
    useLayoutModeStore.getState().mode,
    useSlotLabelsStore.getState().labels,
  )?.layout
  if (!exportStage || !shown || !exported) return null
  const canvas = renderAtNativeSize(exportStage, shown.canvas)
  const size = exported.canvas
  if (!shown.images.includes(null)) return { canvas, size }
  return { canvas: drawStrips(canvas, exportStrips(shown, exported), size), size }
}

/** While an image loads, its slot counts as empty, and would be left out without a word. */
function imageOnTheWay(): boolean {
  return useActiveSlotStore.getState().loading.length > 0
}

function renderOrFail(): HTMLCanvasElement {
  if (imageOnTheWay()) throw new Error('An image is still loading')
  const rendered = renderComparison()
  if (!rendered) throw new Error('There is no comparison to export yet')
  return rendered.canvas
}

/**
 * Whether an export made now leaves some markup out, because it's on an empty panel. Ask
 * after starting the export, which commits an open text edit.
 */
export function markupLeftOut(): boolean {
  const placements = currentPlacements()
  return placements !== null && useAnnotationsStore.getState().annotations.some((a) => onEmptyPanel(a, placements))
}

/** Downloads the comparison as a PNG and returns the file's name. */
export async function saveComparison(now = new Date()): Promise<string> {
  const canvas = renderOrFail()
  const name = exportFileName(now)
  downloadBlob(await canvasToPng(canvas), name)
  return name
}

/** Copies the comparison to the clipboard as a PNG. */
export async function copyComparison(clipboard?: Clipboard) {
  await copyPngToClipboard(canvasToPng(renderOrFail()), clipboard)
}

/**
 * The finding Report will start from (suite handoff, step 7(c)), or null when there's no
 * canvas or an image is still loading. A blank label is named after its slot's default, so the title is never blank.
 */
export function comparisonFindingStub(now = new Date(), id: string = crypto.randomUUID()): Finding | null {
  if (imageOnTheWay()) return null
  const rendered = renderComparison()
  if (!rendered) return null
  const { slots } = useImageSlotsStore.getState()
  const { labels } = useSlotLabelsStore.getState()
  return buildFindingStub({
    id,
    now,
    images: slotIds(slots).flatMap((slot) => {
      const image = slots[slot]
      return image ? [{ image, label: labels[slot].trim() || DEFAULT_LABELS[slot] }] : []
    }),
    annotated: { dataUrl: rendered.canvas.toDataURL('image/png'), ...rendered.size },
  })
}
