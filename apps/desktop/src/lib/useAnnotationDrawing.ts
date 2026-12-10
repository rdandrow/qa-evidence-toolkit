import { useCallback, useEffect, useRef, useState } from 'react'
import type { Annotation, Point } from './annotations'
import {
  extendGesture,
  finishGesture,
  previewGesture,
  startGesture,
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
 *   Escape, a cancelled pointer, or the window losing focus cancels it.
 * - With the text tool, the release opens the in-place text editor (`store/textEditor`) at
 *   the press point. While it's open, a press commits the text first: on an annotation it
 *   then selects it; on empty canvas it ends there, unless nothing was typed yet.
 * - The text tool also types inside a rectangle or an ellipse: a click there opens the editor
 *   as on empty canvas. The press still selects the shape, so a drag moves it: the canvas
 *   calls `cancel` when Konva starts one.
 * - Only primary-button presses count.
 */
export function useAnnotationDrawing(newId: () => string = randomId) {
  // A ref, not state: a move and a release can arrive before React re-renders.
  const gesture = useRef<Gesture | null>(null)
  const [draft, setDraft] = useState<Annotation | null>(null)

  const onPointerDown = useCallback(({ at, hitId, onHandle, button }: CanvasPress) => {
    if (button !== 0 || onHandle) return
    const { select, annotations } = useAnnotationsStore.getState()
    const { tool } = useAnnotationToolStore.getState()
    // While text is being edited, a press commits it. A press on empty canvas then does
    // nothing more (it was a click away), unless the editor was new and still empty: then
    // the press acts as usual, so a second click (or a double-click) places it anew.
    const textEditor = useTextEditorStore.getState()
    let typed = false
    if (textEditor.editing) {
      typed = textEditor.editing.id !== null || textEditor.draft.trim() !== ''
      textEditor.commit()
      if (typed && !hitId) return
    }
    select(hitId)
    // A press alone draws nothing visible; the draft appears on the first move.
    const hitKind = annotations.find((a) => a.id === hitId)?.kind ?? null
    if (!hitId || (!typed && typesInside(tool, hitKind))) gesture.current = startGesture(tool, at)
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

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cancel()
    }
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('keydown', onKeyDown)
    // No pointerup follows a cancelled pointer or a switch to another app.
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('blur', cancel)
    }
  }, [onPointerUp, cancel])

  return { draft, onPointerDown, onPointerMove, onPointerUp, cancel }
}
