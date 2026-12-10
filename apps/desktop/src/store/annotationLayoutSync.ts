import { placementsFor, reconcileAnnotations, type Placements } from '../lib/annotationPlacement'
import { useAnnotationHistoryStore } from './annotationHistory'
import { useImageSlotsStore } from './imageSlots'
import { useLayoutModeStore } from './layoutMode'
import { useSlotLabelsStore } from './slotLabels'
import { useTextEditorStore } from './textEditor'

/** Every slot, and where the canvas shows it now, or null while no image is in. */
export function currentPlacements(): Placements | null {
  return placementsFor(
    useImageSlotsStore.getState().slots,
    useLayoutModeStore.getState().mode,
    useSlotLabelsStore.getState().labels,
  )
}

/**
 * Keeps annotations on the images they were drawn on as the layout changes: an image
 * added, replaced, cleared or removed, the normalization mode switched, or the label band above the images
 * appearing or going (see `reconcileAnnotations`).
 *
 * Clearing an image, or removing its slot, drops the annotations on it and keeps the rest.
 * Once no image is left (the canvas is hidden), it waits, remembering the layout the
 * annotations were last placed on. Returns a function that stops syncing.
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
