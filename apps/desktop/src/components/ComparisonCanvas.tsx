import { Stage, Layer, Rect, Image as KonvaImage } from 'react-konva'
import { useImageSlotsStore } from '../store/imageSlots'
import { useLayoutModeStore } from '../store/layoutMode'
import { computeLayout } from '../lib/layout'
import { useHtmlImage } from '../lib/useHtmlImage'
import { useAnnotationDrawing } from '../lib/useAnnotationDrawing'
import { useAnnotationToolStore } from '../store/annotationTool'
import { AnnotationLayer, ANNOTATION_NAME } from './AnnotationLayer'
import type { KonvaEventObject } from 'konva/lib/Node'

const BACKGROUND_COLOR = '#d4d4d4'

export function ComparisonCanvas() {
  const slotA = useImageSlotsStore((state) => state.slots.A)
  const slotB = useImageSlotsStore((state) => state.slots.B)
  const mode = useLayoutModeStore((state) => state.mode)
  const imageA = useHtmlImage(slotA?.dataUrl ?? null)
  const imageB = useHtmlImage(slotB?.dataUrl ?? null)
  const drawing = useAnnotationDrawing()
  const drawingTool = useAnnotationToolStore((state) => state.tool !== 'select')

  if (!slotA || !slotB) return null

  const layout = computeLayout(slotA, slotB, mode)

  // Konva events -> canvas points (the stage isn't scaled, so pointer = canvas coordinates).
  function onPointerDown(event: KonvaEventObject<PointerEvent>) {
    const at = event.target.getStage()?.getPointerPosition()
    if (!at) return
    drawing.onPointerDown({
      at,
      hitId: event.target.findAncestor(`.${ANNOTATION_NAME}`, true)?.id() ?? null,
      onHandle: Boolean(event.target.findAncestor('Transformer')),
      button: event.evt.button,
    })
  }

  function onPointerMove(event: KonvaEventObject<PointerEvent>) {
    const at = event.target.getStage()?.getPointerPosition()
    if (at) drawing.onPointerMove(at)
  }

  return (
    <Stage
      width={layout.canvas.width}
      height={layout.canvas.height}
      className="rounded border border-neutral-300"
      style={{ cursor: drawingTool ? 'crosshair' : 'default' }}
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
  )
}
