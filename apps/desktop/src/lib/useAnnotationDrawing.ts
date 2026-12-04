import { useCallback, useRef, useState } from 'react'
import type { Annotation, Point } from './annotations'
import {
  extendGesture,
  finishGesture,
  previewGesture,
  startGesture,
  type Gesture,
} from './annotationTools'
import { useAnnotationToolStore } from '../store/annotationTool'
import { useAnnotationsStore } from '../store/annotations'

const randomId = () => crypto.randomUUID()

/**
 * The press-move-release flow on the annotation canvas. The Konva component only turns
 * its events into canvas points (and the id of the annotation under the pointer, if any).
 *
 * - Select tool: pressing an annotation selects it; pressing empty canvas deselects.
 * - Drawing tools: a press starts a gesture, moves update `draft` (the shape to preview),
 *   and the release adds the finished annotation (or nothing, for a stray click).
 */
export function useAnnotationDrawing(newId: () => string = randomId) {
  // A ref, not state: a move and a release can arrive before React re-renders.
  const gesture = useRef<Gesture | null>(null)
  const [draft, setDraft] = useState<Annotation | null>(null)

  const onPointerDown = useCallback((at: Point, hitId: string | null) => {
    // A press alone draws nothing visible; the draft appears on the first move.
    gesture.current = startGesture(useAnnotationToolStore.getState().tool, at)
    if (!gesture.current) useAnnotationsStore.getState().select(hitId)
  }, [])

  const onPointerMove = useCallback((at: Point) => {
    if (!gesture.current) return
    gesture.current = extendGesture(gesture.current, at)
    setDraft(previewGesture(gesture.current, useAnnotationToolStore.getState().style))
  }, [])

  const onPointerUp = useCallback(() => {
    const finished = gesture.current
    gesture.current = null
    setDraft(null)
    if (!finished) return
    const { annotations, add } = useAnnotationsStore.getState()
    const { style } = useAnnotationToolStore.getState()
    const annotation = finishGesture(finished, { id: newId(), style, annotations })
    if (annotation) add(annotation)
  }, [newId])

  const cancel = useCallback(() => {
    gesture.current = null
    setDraft(null)
  }, [])

  return { draft, onPointerDown, onPointerMove, onPointerUp, cancel }
}
