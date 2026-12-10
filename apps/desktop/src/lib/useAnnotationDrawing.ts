import { useCallback, useEffect, useRef, useState } from 'react'
import type { Annotation, Point } from './annotations'
import {
  extendGesture,
  finishGesture,
  previewGesture,
  kindOf,
  startGesture,
  textUnder,
  typesInside,
  type Gesture,
} from './annotationTools'
import { useAnnotationToolStore } from '../store/annotationTool'
import { useAnnotationsStore } from '../store/annotations'
import { useCanvasViewStore } from '../store/canvasView'
import { useTextEditorStore } from '../store/textEditor'

const randomId = () => crypto.randomUUID()

/** A press on the canvas, as the Konva component reports it. */
export interface CanvasPress {
  /** Canvas coordinates. */
  at: Point
  /** The annotation under the pointer, if any. */
  hitId: string | null
  /** Finds every annotation under the pointer, covered ones too. Slow, so called only when needed. */
  idsUnder: () => string[]
  /** True when the press is on a resize handle (Konva's Transformer). */
  onHandle: boolean
  /** The mouse button (`PointerEvent.button`): 0 is the primary button. */
  button: number
}

/**
 * The press-move-release flow on the annotation canvas, modeled on macOS Preview's markup.
 * The Konva component only turns its events into a `CanvasPress` or a canvas point.
 *
 * - With any tool, pressing an annotation selects it (Konva then drags it), and pressing a
 *   resize handle leaves the selection for the Transformer to resize.
 * - Pressing empty canvas clears the selection. With a drawing tool it also starts a
 *   gesture: moves update `draft` (the shape to preview), and the release adds the finished
 *   annotation and selects it (or adds nothing, for a stray click). The release is heard
 *   anywhere in the window, so leaving the canvas mid-drag doesn't end the gesture early.
 *   Escape, a cancelled pointer, a context menu, or the window losing focus cancels it.
 * - With the text tool, the release opens the in-place text editor (`store/textEditor`) at
 *   the press point. While it's open, a press commits the text first: on an annotation it
 *   then selects it; on empty canvas it ends there, unless nothing was typed yet.
 * - The text tool also types inside a rectangle or an ellipse: a click there opens the editor
 *   as on empty canvas, unless it's on text the shape was drawn around, which it selects. A
 *   drag still moves the shape: Konva starting one (`onMoveStart`) drops the click. A click
 *   there that ends a text edit does only that, as on empty canvas.
 * - Double-clicking text, with any tool, edits it in place (as in Preview).
 * - Only primary-button presses count.
 */
export function useAnnotationDrawing(newId: () => string = randomId) {
  // A ref, not state: a move and a release can arrive before React re-renders.
  const gesture = useRef<Gesture | null>(null)
  const [draft, setDraft] = useState<Annotation | null>(null)
  const [moving, setMoving] = useState(false)

  const onPointerDown = useCallback(({ at, hitId, idsUnder, onHandle, button }: CanvasPress) => {
    if (button !== 0 || onHandle) return
    const { select, annotations } = useAnnotationsStore.getState()
    const { tool } = useAnnotationToolStore.getState()
    const inShape = typesInside(tool, kindOf(hitId, annotations))
    // Text the shape was drawn around is pressed through it, so it can be edited.
    const boxedText = inShape ? textUnder(idsUnder(), annotations) : null
    // Where the press would start typing or drawing, if no text is being edited.
    const open = !hitId || (inShape && !boxedText)
    // While text is being edited, a press commits it. A press that would start something then
    // does nothing more (it was a click away), unless the editor was new and still empty: then
    // the press acts as usual, so a second click (or a double-click) places it anew.
    const textEditor = useTextEditorStore.getState()
    if (textEditor.editing) {
      const typed = textEditor.editing.id !== null || textEditor.draft.trim() !== ''
      textEditor.commit()
      if (typed && open) return
    }
    select(boxedText ?? hitId)
    // A press alone draws nothing visible; the draft appears on the first move.
    if (open) gesture.current = startGesture(tool, at)
  }, [])

  const onPointerMove = useCallback((at: Point) => {
    if (!gesture.current) return
    gesture.current = extendGesture(gesture.current, at)
    const { style } = useAnnotationToolStore.getState()
    setDraft(previewGesture(gesture.current, style, useCanvasViewStore.getState().scale))
  }, [])

  const onPointerUp = useCallback(() => {
    const finished = gesture.current
    gesture.current = null
    setDraft(null)
    if (!finished) return
    // Text opens the in-place editor on release, not on the press: the press's own focus
    // change (to the page) would close an editor opened then.
    if (finished.tool === 'text') {
      // A shape typed into was selected by the press. Let it go, so that a color picked or a
      // Delete pressed next isn't meant for it.
      useAnnotationsStore.getState().select(null)
      useTextEditorStore.getState().startNew(finished.points[0])
      return
    }
    const { annotations, add } = useAnnotationsStore.getState()
    const { style } = useAnnotationToolStore.getState()
    const { scale } = useCanvasViewStore.getState()
    const annotation = finishGesture(finished, { id: newId(), style, annotations, scale })
    if (!annotation) return
    add(annotation)
    useAnnotationsStore.getState().select(annotation.id)
  }, [newId])

  const cancel = useCallback(() => {
    gesture.current = null
    setDraft(null)
  }, [])

  /**
   * Konva started moving the annotation `id`: the press was a drag, not a click. With no id
   * (not an annotation) the selection stays as it is.
   */
  const onMoveStart = useCallback(
    (id: string | null) => {
      cancel()
      setMoving(true)
      // A press that ended a text edit selected the text, not the shape under the pointer.
      if (id) useAnnotationsStore.getState().select(id)
    },
    [cancel],
  )

  const onMoveEnd = useCallback(() => setMoving(false), [])

  const onDoubleClick = useCallback(({ idsUnder, onHandle, button }: CanvasPress) => {
    if (button !== 0 || onHandle) return
    const text = textUnder(idsUnder(), useAnnotationsStore.getState().annotations)
    if (text) useTextEditorStore.getState().startEdit(text)
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cancel()
    }
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('keydown', onKeyDown)
    // No pointerup follows a cancelled pointer or a switch to another app, and a context menu
    // (on macOS, Ctrl+click is a primary press) can swallow it.
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('blur', cancel)
    window.addEventListener('contextmenu', cancel)
    return () => {
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('blur', cancel)
      window.removeEventListener('contextmenu', cancel)
    }
  }, [onPointerUp, cancel])

  /** The drag in progress, for the cursor. */
  const dragging: 'drawing' | 'moving' | null = moving ? 'moving' : draft ? 'drawing' : null

  return { draft, dragging, onPointerDown, onPointerMove, onPointerUp, cancel, onMoveStart, onMoveEnd, onDoubleClick }
}
