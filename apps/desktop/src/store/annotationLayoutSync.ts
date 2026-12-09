import { placementsFor, reconcileAnnotations, type Placements } from '../lib/annotationPlacement'
import { useAnnotationHistoryStore } from './annotationHistory'
import { useImageSlotsStore } from './imageSlots'
import { useLayoutModeStore } from './layoutMode'
import { useSlotLabelsStore } from './slotLabels'
import { useTextEditorStore } from './textEditor'

function currentPlacements(): Placements | null {
  return placementsFor(
    useImageSlotsStore.getState().slots,
    useLayoutModeStore.getState().mode,
    useSlotLabelsStore.getState().labels,
  )
}

/**
 * Keeps annotations on the images they were drawn on as the layout changes: an image
 * replaced or cleared, the normalization mode switched, or the label band above the images
 * appearing or going (see `reconcileAnnotations`).
 *
 * Remembers the layout the annotations were last placed on. While an image is missing
 * (the canvas is hidden), it keeps everything and waits, so clearing "Actual" and loading a
 * new capture keeps the markup on "Expected". Returns a function that stops syncing.
 */
export function syncAnnotationsWithLayout(): () => void {
  let drawnOn = currentPlacements()

  function onLayoutChange() {
    // Text still being typed (a dropped file ends no edit by blur) is committed first, so
    // it's placed with the rest, not left in an editor on the old layout.
    useTextEditorStore.getState().commit()
    const now = currentPlacements()
    if (!now) return
    if (drawnOn) {
      // Undo steps are re-placed too, and the change itself isn't one.
      const from = drawnOn
      useAnnotationHistoryStore
        .getState()
        .rebase((annotations) => reconcileAnnotations(annotations, from, now))
    }
    drawnOn = now
  }

  const stopSlots = useImageSlotsStore.subscribe(onLayoutChange)
  const stopMode = useLayoutModeStore.subscribe(onLayoutChange)
  // Retyping a label moves nothing: only the band appearing or going changes the layout.
  const stopLabels = useSlotLabelsStore.subscribe(onLayoutChange)
  return () => {
    stopSlots()
    stopMode()
    stopLabels()
  }
}
