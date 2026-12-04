import { placementsFor, reconcileAnnotations, type Placements } from '../lib/annotationPlacement'
import { useAnnotationsStore } from './annotations'
import { useImageSlotsStore } from './imageSlots'
import { useLayoutModeStore } from './layoutMode'

function currentPlacements(): Placements | null {
  return placementsFor(useImageSlotsStore.getState().slots, useLayoutModeStore.getState().mode)
}

/**
 * Keeps annotations on the images they were drawn on as the layout changes: an image
 * replaced or cleared, or the normalization mode switched (see `reconcileAnnotations`).
 *
 * Remembers the layout the annotations were last placed on. While an image is missing
 * (the canvas is hidden), it keeps everything and waits, so clearing "Actual" and loading a
 * new capture keeps the markup on "Expected". Returns a function that stops syncing.
 */
export function syncAnnotationsWithLayout(): () => void {
  let drawnOn = currentPlacements()

  function onLayoutChange() {
    const now = currentPlacements()
    if (!now) return
    if (drawnOn) {
      const { annotations, replaceAll } = useAnnotationsStore.getState()
      replaceAll(reconcileAnnotations(annotations, drawnOn, now))
    }
    drawnOn = now
  }

  const stopSlots = useImageSlotsStore.subscribe(onLayoutChange)
  const stopMode = useLayoutModeStore.subscribe(onLayoutChange)
  return () => {
    stopSlots()
    stopMode()
  }
}
