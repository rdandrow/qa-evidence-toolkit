import { KonvaRenderer } from 'react-konva'
import {
  canvasToPng,
  copyPngToClipboard,
  downloadBlob,
  exportFileName,
  renderAtNativeSize,
  type ExportableStage,
} from '../lib/canvasExport'
import { currentLayout } from './currentLayout'
import { useTextEditorStore } from './textEditor'

/**
 * Export and copy: each one draws the comparison as it is now, from the
 * Stage `ComparisonCanvas` registers. The Stage is a DOM handle, so it's kept here and
 * never in a store's state.
 */
let exportStage: ExportableStage | null = null

/** Called by `ComparisonCanvas` when its Stage mounts (and with null when it unmounts). */
export function setExportStage(stage: ExportableStage | null) {
  exportStage = stage
}

/**
 * The comparison drawn at its native size, or null when there's no canvas. An open text
 * edit is committed first: text being edited is hidden on the Stage.
 *
 * The annotation layer subscribes to the stores itself, under react-konva's own React
 * renderer, which applies a store change in a microtask. `react-dom`'s `flushSync` doesn't
 * reach it (the export then missed the text, found by the e2e pixel check):
 * `KonvaRenderer.flushSyncFromReconciler` is the same flush for react-konva's roots.
 */
export function renderComparison(): HTMLCanvasElement | null {
  KonvaRenderer.flushSyncFromReconciler(() => useTextEditorStore.getState().commit())
  const layout = currentLayout()
  if (!exportStage || !layout) return null
  return renderAtNativeSize(exportStage, layout.canvas)
}

function renderOrFail(): HTMLCanvasElement {
  const canvas = renderComparison()
  if (!canvas) throw new Error('There is no comparison to export yet')
  return canvas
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

