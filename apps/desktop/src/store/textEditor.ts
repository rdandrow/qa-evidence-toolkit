import { create } from 'zustand'
import type { Point } from '../lib/annotations'
import { finishGesture } from '../lib/annotationTools'
import type { TextEdit } from '../lib/textEditing'
import { useAnnotationToolStore } from './annotationTool'
import { useAnnotationsStore } from './annotations'
import { useCanvasViewStore } from './canvasView'

export interface TextEditorState {
  editing: TextEdit | null
  /** The text as typed so far; nothing is written to the annotations until `commit`. */
  draft: string
  /** Opens an empty editor at `at` (canvas px), committing any open edit first. */
  startNew: (at: Point) => void
  /** Opens the editor on a text annotation and selects it. Other ids are ignored. */
  startEdit: (id: string) => void
  setDraft: (draft: string) => void
  /**
   * Writes the draft: new text is added (in the tool style, sized on screen) and selected;
   * existing text is changed. Trailing blank lines and spaces are dropped (they'd make the
   * text's box taller than what shows). Empty or whitespace-only text adds nothing, or
   * deletes the existing text.
   */
  commit: (newId?: () => string) => void
  /** Closes the editor without writing anything. */
  cancel: () => void
}

const randomId = () => crypto.randomUUID()

export const useTextEditorStore = create<TextEditorState>((set, get) => ({
  editing: null,
  draft: '',
  startNew: (at) => {
    get().commit()
    set({ editing: { id: null, at }, draft: '' })
  },
  startEdit: (id) => {
    const target = useAnnotationsStore.getState().annotations.find((a) => a.id === id)
    if (target?.kind !== 'text') return
    get().commit()
    useAnnotationsStore.getState().select(id)
    set({ editing: { id }, draft: target.text })
  },
  setDraft: (draft) => set((state) => (state.draft === draft ? state : { draft })),
  commit: (newId = randomId) => {
    const { editing } = get()
    if (!editing) return
    const draft = get().draft.trimEnd()
    set({ editing: null, draft: '' })
    const annotations = useAnnotationsStore.getState()
    const empty = draft === ''
    if (editing.id !== null) {
      if (empty) annotations.remove(editing.id)
      else annotations.setText(editing.id, draft)
      return
    }
    if (empty) return
    const added = finishGesture(
      { tool: 'text', points: [editing.at] },
      {
        id: newId(),
        style: useAnnotationToolStore.getState().style,
        annotations: annotations.annotations,
        text: draft,
        scale: useCanvasViewStore.getState().scale,
      },
    )
    if (!added) return
    annotations.add(added)
    annotations.select(added.id)
  },
  cancel: () => set((state) => (state.editing ? { editing: null, draft: '' } : state)),
}))
