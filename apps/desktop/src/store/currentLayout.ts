import { computeLayout, type LayoutResult } from '../lib/layout'
import { useImageSlotsStore } from './imageSlots'
import { useLayoutModeStore } from './layoutMode'
import { useSlotLabelsStore } from './slotLabels'

/** The layout the canvas is drawn with now, or null until both images are in. */
export function currentLayout(): LayoutResult | null {
  const { A, B } = useImageSlotsStore.getState().slots
  const { labels } = useSlotLabelsStore.getState()
  return A && B
    ? computeLayout(A, B, useLayoutModeStore.getState().mode, { labels: { a: labels.A, b: labels.B } })
    : null
}
