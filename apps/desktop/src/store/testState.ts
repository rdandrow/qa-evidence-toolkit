import type { Annotation, AnnotationStyle } from '../lib/annotations'
import type { Tool } from '../lib/annotationTools'
import { slotIds } from '../lib/slots'
import type { LayoutResult, NormalizationMode } from '../lib/layout'
import { useActiveSlotStore } from './activeSlot'
import { useAnnotationHistoryStore } from './annotationHistory'
import { useAnnotationToolStore } from './annotationTool'
import { useAnnotationsStore } from './annotations'
import { useCanvasViewStore } from './canvasView'
import { currentLayout } from './currentLayout'
import { useImageSlotsStore, type SlotId } from './imageSlots'
import { useLayoutModeStore } from './layoutMode'
import { useSlotLabelsStore } from './slotLabels'
import { useTextEditorStore } from './textEditor'

/**
 * What end-to-end tests read to check the canvas. Konva shapes aren't in the accessibility
 * tree, so a test asserts on this (in native canvas coordinates) and on a screenshot,
 * not on Konva's nodes. Plain data, so it survives the trip out of the page.
 *
 * This is the contract with `e2e/`: add to it freely, but renaming or removing a field
 * breaks specs.
 */
export interface TestState {
  /** Each slot on the page: its image by name and native size (not its data), or null when empty. */
  slots: Partial<Record<SlotId, { name: string; width: number; height: number } | null>>
  /** The label of each slot on the page, as typed. */
  labels: Partial<Record<SlotId, string>>
  /** The slot a paste would replace, if the user pressed one. */
  activeSlot: SlotId | null
  /** Slots with an image on the way. Set as soon as a load starts, before the image arrives. */
  loadingSlots: SlotId[]
  mode: NormalizationMode
  /**
   * The layout the canvas is drawn with, in whole canvas px, or null while no image is in.
   * Its lists have one entry per slot on the page, in order. `layout.labels` is the band above the images, or null when every label is blank.
   */
  layout: LayoutResult | null
  /** Screen px per canvas px. A canvas point (x, y) is drawn at the canvas's top-left + (x, y) * scale. */
  scale: number
  annotations: Annotation[]
  selectedId: string | null
  tool: Tool
  style: AnnotationStyle
  /** The text in the open text editor, or null when it's closed. */
  textDraft: string | null
  undoSteps: number
  redoSteps: number
}

export function readTestState(): TestState {
  const { slots } = useImageSlotsStore.getState()
  const ids = slotIds(slots)
  const { mode } = useLayoutModeStore.getState()
  const { labels } = useSlotLabelsStore.getState()
  const { annotations, selectedId } = useAnnotationsStore.getState()
  const { tool, style } = useAnnotationToolStore.getState()
  const { past, future } = useAnnotationHistoryStore.getState()
  const { editing, draft } = useTextEditorStore.getState()
  const summary = (id: SlotId) => {
    const image = slots[id]
    return image ? { name: image.name, width: image.width, height: image.height } : null
  }

  return {
    slots: Object.fromEntries(ids.map((id) => [id, summary(id)])),
    labels: Object.fromEntries(ids.map((id) => [id, labels[id]])),
    activeSlot: useActiveSlotStore.getState().active,
    loadingSlots: useActiveSlotStore.getState().loading,
    mode,
    layout: currentLayout()?.layout ?? null,
    scale: useCanvasViewStore.getState().scale,
    annotations,
    selectedId,
    tool,
    style,
    textDraft: editing ? draft : null,
    undoSteps: past.length,
    redoSteps: future.length,
  }
}
