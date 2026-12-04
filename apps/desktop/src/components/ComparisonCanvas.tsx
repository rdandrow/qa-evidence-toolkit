import { Stage, Layer, Rect, Image as KonvaImage } from 'react-konva'
import { useImageSlotsStore } from '../store/imageSlots'
import { useLayoutModeStore } from '../store/layoutMode'
import { computeLayout, displayScale } from '../lib/layout'
import { cursorFor } from '../lib/annotationTools'
import { useHtmlImage } from '../lib/useHtmlImage'
import { useAnnotationDrawing } from '../lib/useAnnotationDrawing'
import { useAvailableSize } from '../lib/useAvailableSize'
import { useAnnotationToolStore } from '../store/annotationTool'
import { useCanvasViewStore } from '../store/canvasView'
import { useEffect, useState } from 'react'
import { AnnotationLayer, ANNOTATION_NAME } from './AnnotationLayer'
import type { KonvaEventObject } from 'konva/lib/Node'

const BACKGROUND_COLOR = '#d4d4d4'

/** The share of the window height the canvas may take, leaving room for the controls. */
const MAX_HEIGHT_FRACTION = 0.75

export function ComparisonCanvas() {
  const slotA = useImageSlotsStore((state) => state.slots.A)
  const slotB = useImageSlotsStore((state) => state.slots.B)
  const mode = useLayoutModeStore((state) => state.mode)
  const imageA = useHtmlImage(slotA?.dataUrl ?? null)
  const imageB = useHtmlImage(slotB?.dataUrl ?? null)
  const drawing = useAnnotationDrawing()
  const tool = useAnnotationToolStore((state) => state.tool)
  const [overAnnotation, setOverAnnotation] = useState(false)
  const [measureRef, available] = useAvailableSize()
  const setViewScale = useCanvasViewStore((state) => state.setScale)

  const layout = slotA && slotB ? computeLayout(slotA, slotB, mode) : null
  // The canvas keeps its native size (annotation coordinates, export); the Stage only
  // displays it scaled down to fit the page.
  const scale = layout
    ? displayScale(layout.canvas, {
        width: available.width,
        height: available.height * MAX_HEIGHT_FRACTION,
      })
    : 1

  // Tools read the scale to make sizes chosen on screen look as chosen.
  useEffect(() => setViewScale(scale), [scale, setViewScale])

  if (!layout) return null

  // Konva events -> canvas points. The relative position undoes the display scale, so
  // annotations are stored in native canvas coordinates.
  const hitId = (event: KonvaEventObject<PointerEvent>) =>
    event.target.findAncestor(`.${ANNOTATION_NAME}`, true)?.id() ?? null

  function onPointerDown(event: KonvaEventObject<PointerEvent>) {
    const at = event.target.getStage()?.getRelativePointerPosition()
    if (!at) return
    drawing.onPointerDown({
      at,
      hitId: hitId(event),
      onHandle: Boolean(event.target.findAncestor('Transformer')),
      button: event.evt.button,
    })
  }

  function onPointerMove(event: KonvaEventObject<PointerEvent>) {
    setOverAnnotation(hitId(event) !== null)
    const at = event.target.getStage()?.getRelativePointerPosition()
    if (at) drawing.onPointerMove(at)
  }

  return (
    // The wrapper takes the full width and is what gets measured; the Stage sits inside it.
    // An outline (not a border) keeps the frame from adding to the measured width.
    <div ref={measureRef} className="flex w-full justify-center">
      <Stage
        // Whole pixels: a fractional canvas size makes the browser resample (and blur) it.
        width={Math.floor(layout.canvas.width * scale)}
        height={Math.floor(layout.canvas.height * scale)}
        scaleX={scale}
        scaleY={scale}
        className="rounded outline outline-1 outline-neutral-300"
        style={{ cursor: cursorFor(tool, overAnnotation, drawing.draft !== null) }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
      >
        <Layer>
          <Rect x={0} y={0} width={layout.canvas.width} height={layout.canvas.height} fill={BACKGROUND_COLOR} />
          {imageA && (
            <KonvaImage image={imageA} x={layout.a.x} y={layout.a.y} width={layout.a.width} height={layout.a.height} />
          )}
          {imageB && (
            <KonvaImage image={imageB} x={layout.b.x} y={layout.b.y} width={layout.b.width} height={layout.b.height} />
          )}
        </Layer>
        <AnnotationLayer draft={drawing.draft} />
      </Stage>
    </div>
  )
}
