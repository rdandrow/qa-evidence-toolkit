import type { Finding } from '@qa-evidence-toolkit/core'
import { KonvaRenderer } from 'react-konva'
import {
  canvasToPng,
  copyPngToClipboard,
  downloadBlob,
  drawStrips,
  exportFileName,
  exportStrips,
  fitsOneCanvas,
  renderAtNativeSize,
  type CanvasSize,
  type ExportableStage,
} from '../lib/canvasExport'
import { desktopApp } from '../lib/desktopApp'
import { onEmptyPanel } from '../lib/annotationPlacement'
import { ANNOTATION_NAME } from '../lib/annotationTools'
import { buildFindingStub } from '../lib/finding'
import { NORMALIZATION_MODES } from '../lib/normalizationModes'
import { layoutSlots, loadedSlots, slotIds } from '../lib/slots'
import { STILL_LOADING, useActiveSlotStore } from './activeSlot'
import { currentPlacements } from './annotationLayoutSync'
import { currentLayout } from './currentLayout'
import { useImageSlotsStore } from './imageSlots'
import { useLayoutModeStore } from './layoutMode'
import { DEFAULT_LABELS, useSlotLabelsStore } from './slotLabels'
import { useTextEditorStore } from './textEditor'
import { currentWork, markExported } from './unexportedWork'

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

/** Why an image of this size can't be made, and what would help. */
function tooLarge({ width, height }: CanvasSize): Error {
  const slots = loadedSlots(useImageSlotsStore.getState().slots)
  const { labels } = useSlotLabelsStore.getState()
  const fitting = NORMALIZATION_MODES.filter(({ value }) => {
    const size = layoutSlots(slots, value, labels)?.layout.canvas
    return size && fitsOneCanvas(size)
  }).map(({ label }) => label)
  const advice = fitting.length > 0 ? fitting.join(' or ') : 'fewer or smaller images'
  return new Error(`${width} × ${height} pixels is too large an image. Try ${advice}.`)
}

/**
 * The comparison drawn at its native size, or null when there's no canvas. The empty panels
 * of missing images are left out, as if their slots weren't there. An open text
 * edit is committed first: text being edited is hidden on the Stage. Throws when the image
 * would be larger than a browser can draw.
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
  const stage = exportStage
  const size = exported.canvas
  if (!fitsOneCanvas(size)) throw tooLarge(size)
  if (!shown.images.includes(null)) return { canvas: renderAtNativeSize(stage, size), size }
  const draw = (x: number, width: number) => renderAtNativeSize(stage, { width, height: size.height }, x)
  return { canvas: drawStrips(draw, exportStrips(shown, exported), size), size }
}

/** While an image loads, its slot counts as empty, and would be left out without a word. */
function imageOnTheWay(): boolean {
  return useActiveSlotStore.getState().loading.length > 0
}

function renderOrFail(): HTMLCanvasElement {
  if (imageOnTheWay()) throw new Error(STILL_LOADING)
  const rendered = renderComparison()
  if (!rendered) throw new Error('There is no comparison to export yet')
  return rendered.canvas
}

/**
 * Whether an export made now leaves some markup out, because it's on an empty panel. Read
 * from the Stage, where text has its width. Ask after starting the export, which commits an
 * open text edit.
 */
export function markupLeftOut(): boolean {
  const stage = exportStage
  const placements = currentPlacements()
  if (!stage || !placements) return false
  return stage
    .find(`.${ANNOTATION_NAME}`)
    .some((node) => onEmptyPanel(node.getClientRect({ relativeTo: node.getStage() ?? undefined, skipStroke: true }), placements))
}

/**
 * The work an export just drew, to record once it's out: ask after drawing, which commits an
 * open text edit, and before anything can change. Null when the image doesn't show all of it,
 * because markup left out of it would still be lost with the app.
 */
const drawnWork = () => (markupLeftOut() ? null : currentWork())

/**
 * Saves the comparison as a PNG and returns the file's name: in a browser as a download, in
 * the desktop app where the Save dialog says (null when that's cancelled).
 */
export async function saveComparison(now = new Date()): Promise<string | null> {
  const canvas = renderOrFail()
  const work = drawnWork()
  const name = exportFileName(now)
  const png = await canvasToPng(canvas)
  const app = desktopApp()
  if (!app) {
    downloadBlob(png, name)
    markExported(work)
    return name
  }
  const result = await app.saveImage(name, new Uint8Array(await png.arrayBuffer()))
  if (result.status === 'failed') throw new Error(result.reason)
  if (result.status === 'cancelled') return null
  markExported(work)
  return result.name
}

/** Copies the comparison to the clipboard as a PNG. */
export async function copyComparison(clipboard?: Clipboard) {
  const canvas = renderOrFail()
  const work = drawnWork()
  await copyPngToClipboard(canvasToPng(canvas), clipboard)
  markExported(work)
}

/**
 * The finding Report will start from (suite handoff, step 7(c)), or null when there's no
 * canvas or an image is still loading. Throws when the image is too large to draw. A blank label is named after its slot's default, so the title is never blank.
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
