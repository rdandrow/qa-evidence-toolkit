import { create } from 'zustand'
import type { Annotation } from '../lib/annotations'
import {
  mapHistory,
  record,
  redo,
  samePlainData,
  undo,
  withoutRepeats,
  type History,
  type Step,
} from '../lib/history'
import { useAnnotationsStore } from './annotations'

export interface AnnotationHistoryState extends History<Annotation[]> {
  /** Restores the annotations before the last change. The selection stays if it still exists. */
  undo: () => void
  /** Re-applies the last undone change. */
  redo: () => void
  /**
   * Re-places the current annotations and every saved step with `update`, without recording
   * a step. Used when the layout changes, so undo keeps working on the new layout. Steps
   * that end up changing nothing (they differed only by annotations the update dropped)
   * are removed, so every undo still does something.
   */
  rebase: (update: (annotations: Annotation[]) => Annotation[]) => void
}

// True while this store writes the annotations itself, so the write isn't recorded.
let applying = false

function apply(annotations: Annotation[]) {
  applying = true
  try {
    useAnnotationsStore.getState().replaceAll(annotations)
  } finally {
    applying = false
  }
}

export const useAnnotationHistoryStore = create<AnnotationHistoryState>((set, get) => {
  function step(move: typeof undo) {
    const result: Step<Annotation[]> | null = move(get(), useAnnotationsStore.getState().annotations)
    if (!result) return
    set(result.history)
    apply(result.present)
  }

  return {
    past: [],
    future: [],
    undo: () => step(undo),
    redo: () => step(redo),
    rebase: (update) => {
      const present = update(useAnnotationsStore.getState().annotations)
      const next = withoutRepeats(mapHistory(get(), update), present, samePlainData)
      if (next !== get()) set(next)
      apply(present)
    },
  }
})

/**
 * Records every change to the annotation list as an undo step: any action that replaces the
 * list counts, and selection doesn't. Returns a function that stops recording.
 */
export function trackAnnotationHistory(): () => void {
  return useAnnotationsStore.subscribe((state, previous) => {
    if (applying || state.annotations === previous.annotations) return
    useAnnotationHistoryStore.setState((history) => record(history, previous.annotations))
  })
}
