import type { Annotation, AnnotationStyle } from '../lib/annotations'
import type { Tool } from '../lib/annotationTools'
import { computeLayout, type LayoutResult, type NormalizationMode } from '../lib/layout'
import { useActiveSlotStore } from './activeSlot'
import { useAnnotationHistoryStore } from './annotationHistory'
import { useAnnotationToolStore } from './annotationTool'
import { useAnnotationsStore } from './annotations'
import { useCanvasViewStore } from './canvasView'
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
  /** Each slot's image by name and native size (not its data), or null when empty. */
  slots: Record<SlotId, { name: string; width: number; height: number } | null>
  /** Each image's label, as typed. */
  labels: Record<SlotId, string>
  /** The slot a paste would replace, if the user pressed one. */
  activeSlot: SlotId | null
  /** Slots with an image on the way. Set as soon as a load starts, before the image arrives. */
  loadingSlots: SlotId[]
  mode: NormalizationMode
  /**
   * The layout the canvas is drawn with, in whole canvas px, or null until both images are
   * in. `layout.labels` is the band above the images, or null when every label is blank.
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
  const { A, B } = useImageSlotsStore.getState().slots
  const { mode } = useLayoutModeStore.getState()
  const { labels } = useSlotLabelsStore.getState()
  const { annotations, selectedId } = useAnnotationsStore.getState()
  const { tool, style } = useAnnotationToolStore.getState()
  const { past, future } = useAnnotationHistoryStore.getState()
  const { editing, draft } = useTextEditorStore.getState()
  const summary = (image: typeof A) =>
    image && { name: image.name, width: image.width, height: image.height }

  return {
    slots: { A: summary(A), B: summary(B) },
    labels,
    activeSlot: useActiveSlotStore.getState().active,
    loadingSlots: useActiveSlotStore.getState().loading,
    mode,
    layout: A && B ? computeLayout(A, B, mode, { labels: { a: labels.A, b: labels.B } }) : null,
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
