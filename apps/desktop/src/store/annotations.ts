import { create } from 'zustand'
import {
  moveAnnotation,
  transformAnnotation,
  type Annotation,
  type AnnotationTransform,
} from '../lib/annotations'

export interface AnnotationsState {
  /** In drawing order: later entries render on top. */
  annotations: Annotation[]
  selectedId: string | null
  add: (annotation: Annotation) => void
  /** Selects an existing annotation, or clears the selection with null. Unknown ids are ignored. */
  select: (id: string | null) => void
  move: (id: string, dx: number, dy: number) => void
  transform: (id: string, transform: AnnotationTransform) => void
  setText: (id: string, text: string) => void
  remove: (id: string) => void
  clear: () => void
}

/**
 * Replaces the annotation with `id` by `update(annotation)`. Returns the state unchanged
 * (same array) when no annotation has that id, so an unknown id is a no-op.
 */
function updateOne(
  annotations: Annotation[],
  id: string,
  update: (annotation: Annotation) => Annotation,
): Partial<AnnotationsState> {
  const index = annotations.findIndex((a) => a.id === id)
  if (index === -1) return {}
  return { annotations: annotations.with(index, update(annotations[index])) }
}

export const useAnnotationsStore = create<AnnotationsState>((set) => ({
  annotations: [],
  selectedId: null,
  add: (annotation) => set((state) => ({ annotations: [...state.annotations, annotation] })),
  select: (id) =>
    set((state) =>
      id === null || state.annotations.some((a) => a.id === id) ? { selectedId: id } : {},
    ),
  move: (id, dx, dy) =>
    set((state) => updateOne(state.annotations, id, (a) => moveAnnotation(a, dx, dy))),
  transform: (id, transform) =>
    set((state) => updateOne(state.annotations, id, (a) => transformAnnotation(a, transform))),
  setText: (id, text) =>
    set((state) =>
      updateOne(state.annotations, id, (a) => (a.kind === 'text' ? { ...a, text } : a)),
    ),
  remove: (id) =>
    set((state) => {
      if (!state.annotations.some((a) => a.id === id)) return {}
      return {
        annotations: state.annotations.filter((a) => a.id !== id),
        selectedId: state.selectedId === id ? null : state.selectedId,
      }
    }),
  clear: () => set({ annotations: [], selectedId: null }),
}))
