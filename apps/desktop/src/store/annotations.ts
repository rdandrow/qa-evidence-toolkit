import { create } from 'zustand'
import {
  moveAnnotation,
  transformAnnotation,
  type Annotation,
  type AnnotationStyle,
  type AnnotationTransform,
} from '../lib/annotations'

export interface AnnotationsState {
  /** In drawing order: later entries render on top. */
  annotations: Annotation[]
  selectedId: string | null
  /** Appends in drawing order. An id that's already used is ignored. */
  add: (annotation: Annotation) => void
  /** Selects an existing annotation, or clears the selection with null. Unknown ids are ignored. */
  select: (id: string | null) => void
  move: (id: string, dx: number, dy: number) => void
  /** Moves an annotation's origin to (x, y), as a Konva drag reports it. */
  moveTo: (id: string, x: number, y: number) => void
  transform: (id: string, transform: AnnotationTransform) => void
  setText: (id: string, text: string) => void
  /** Changes the color and/or stroke width of one annotation. */
  restyle: (id: string, style: Partial<AnnotationStyle>) => void
  /**
   * Replaces the whole list (used when the layout changes; see annotationLayoutSync). The
   * selection is kept only if its annotation is still there.
   */
  replaceAll: (annotations: Annotation[]) => void
  remove: (id: string) => void
  clear: () => void
}

/**
 * Replaces the annotation with `id` by `update(annotation)`. Returns `state` itself when no
 * annotation has that id, or when `update` returns the annotation unchanged: Zustand skips the update and notifies no subscriber only when
 * the returned value is the identical state object (an empty `{}` still notifies).
 */
function updateOne(
  state: AnnotationsState,
  id: string,
  update: (annotation: Annotation) => Annotation,
): AnnotationsState | Partial<AnnotationsState> {
  const index = state.annotations.findIndex((a) => a.id === id)
  if (index === -1) return state
  const next = update(state.annotations[index])
  if (next === state.annotations[index]) return state
  return { annotations: state.annotations.with(index, next) }
}

const has = (state: AnnotationsState, id: string) => state.annotations.some((a) => a.id === id)

export const useAnnotationsStore = create<AnnotationsState>((set) => ({
  annotations: [],
  selectedId: null,
  add: (annotation) =>
    set((state) =>
      has(state, annotation.id) ? state : { annotations: [...state.annotations, annotation] },
    ),
  select: (id) =>
    set((state) =>
      (id === null || has(state, id)) && id !== state.selectedId ? { selectedId: id } : state,
    ),
  move: (id, dx, dy) => set((state) => updateOne(state, id, (a) => moveAnnotation(a, dx, dy))),
  moveTo: (id, x, y) =>
    set((state) => updateOne(state, id, (a) => (a.x === x && a.y === y ? a : { ...a, x, y }))),
  transform: (id, transform) =>
    set((state) => updateOne(state, id, (a) => transformAnnotation(a, transform))),
  setText: (id, text) =>
    set((state) => updateOne(state, id, (a) => (a.kind === 'text' && a.text !== text ? { ...a, text } : a))),
  restyle: (id, style) =>
    set((state) =>
      updateOne(state, id, (a) => {
        const next = { ...a, ...style }
        return next.color === a.color && next.strokeWidth === a.strokeWidth ? a : next
      }),
    ),
  replaceAll: (annotations) =>
    set((state) => {
      if (annotations === state.annotations) return state
      const kept = annotations.some((a) => a.id === state.selectedId)
      return { annotations, selectedId: kept ? state.selectedId : null }
    }),
  remove: (id) =>
    set((state) => {
      if (!has(state, id)) return state
      return {
        annotations: state.annotations.filter((a) => a.id !== id),
        selectedId: state.selectedId === id ? null : state.selectedId,
      }
    }),
  clear: () =>
    set((state) =>
      state.annotations.length === 0 && state.selectedId === null
        ? state
        : { annotations: [], selectedId: null },
    ),
}))
