import { Stage, Layer, Rect, Image as KonvaImage, Text as KonvaText } from 'react-konva'
import { useImageSlotsStore } from '../store/imageSlots'
import { useLayoutModeStore } from '../store/layoutMode'
import { computeLayout, displayScale } from '../lib/layout'
import { clampPoint, cursorFor } from '../lib/annotationTools'
import { useHtmlImage } from '../lib/useHtmlImage'
import { useAnnotationDrawing } from '../lib/useAnnotationDrawing'
import { useAvailableSize } from '../lib/useAvailableSize'
import { useAnnotationToolStore } from '../store/annotationTool'
import { useCanvasViewStore } from '../store/canvasView'
import { useSlotLabelsStore } from '../store/slotLabels'
import { TEXT_FONT_FAMILY } from '../lib/textEditing'
import { setExportStage } from '../store/comparisonExport'
import { useEffect, useRef, useState } from 'react'
import type Konva from 'konva'
import { AnnotationLayer, ANNOTATION_NAME } from './AnnotationLayer'
import { TextEditor } from './TextEditor'
import type { KonvaEventObject } from 'konva/lib/Node'

// The gap between images and any letterbox space: white, on screen and in an export (owner's choice).
const BACKGROUND_COLOR = '#ffffff'
const LABEL_COLOR = '#171717'

/** The share of the window height the canvas may take, leaving room for the controls. */
const MAX_HEIGHT_FRACTION = 0.75

export function ComparisonCanvas() {
  const slotA = useImageSlotsStore((state) => state.slots.A)
  const slotB = useImageSlotsStore((state) => state.slots.B)
  const mode = useLayoutModeStore((state) => state.mode)
  const labels = useSlotLabelsStore((state) => state.labels)
  const imageA = useHtmlImage(slotA?.dataUrl ?? null)
  const imageB = useHtmlImage(slotB?.dataUrl ?? null)
  const drawing = useAnnotationDrawing()
  const tool = useAnnotationToolStore((state) => state.tool)
  const [overAnnotation, setOverAnnotation] = useState(false)
  const stageRef = useRef<Konva.Stage>(null)
  const [measureRef, available] = useAvailableSize()
  const setViewScale = useCanvasViewStore((state) => state.setScale)

  const layout =
    slotA && slotB ? computeLayout(slotA, slotB, mode, { labels: { a: labels.A, b: labels.B } }) : null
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

  // Drawing moves are heard on the whole window, so a drag that leaves the canvas still
  // follows the pointer (clamped to the canvas edge) until it's released.
  const canvasWidth = layout?.canvas.width ?? 0
  const canvasHeight = layout?.canvas.height ?? 0
  const { onPointerMove: moveDrawing } = drawing
  useEffect(() => {
    function onWindowPointerMove(event: PointerEvent) {
      const stage = stageRef.current
      if (!stage) return
      stage.setPointersPositions(event)
      const at = stage.getRelativePointerPosition()
      if (at) moveDrawing(clampPoint(at, { width: canvasWidth, height: canvasHeight }))
    }
    window.addEventListener('pointermove', onWindowPointerMove)
    return () => window.removeEventListener('pointermove', onWindowPointerMove)
  }, [moveDrawing, canvasWidth, canvasHeight])

  // Export, copy and the finding stub draw from this Stage, once both images are decoded:
  // a new or replaced image is decoded after the layout already has its size, and an
  // export then would have an empty cell. Until then they say there's nothing to export.
  const imagesDrawn = layout !== null && imageA !== null && imageB !== null
  useEffect(() => {
    if (!imagesDrawn) return
    setExportStage(stageRef.current)
    return () => setExportStage(null)
  }, [imagesDrawn])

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

  // Over the canvas, moves only update the hover cursor; drawing moves come from the window.
  function onPointerMove(event: KonvaEventObject<PointerEvent>) {
    setOverAnnotation(hitId(event) !== null)
  }

  // Whole pixels: a fractional canvas size makes the browser resample (and blur) it.
  const stageSize = {
    width: Math.floor(layout.canvas.width * scale),
    height: Math.floor(layout.canvas.height * scale),
  }

  return (
    // The wrapper takes the full width and is what gets measured; the Stage sits inside it.
    // An outline (not a border) keeps the frame from adding to the measured width.
    <div ref={measureRef} className="flex w-full justify-center">
      {/* Positioned at the Stage's top-left, so the text editor can be laid over it. */}
      <div className="relative" data-testid="comparison-canvas">
        <Stage
          ref={stageRef}
          width={stageSize.width}
          height={stageSize.height}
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
            {/* Each image's label, in the band the layout reserves above it. Part of the canvas,
                so part of an export. One line, cut with an ellipsis if it's wider than the image. */}
            {layout.labels &&
              [layout.labels.a, layout.labels.b].map((label, index) => (
                <KonvaText
                  key={index}
                  {...label}
                  fontSize={layout.labels?.fontSize}
                  padding={layout.labels?.padding}
                  fontFamily={TEXT_FONT_FAMILY}
                  fill={LABEL_COLOR}
                  align="center"
                  verticalAlign="middle"
                  wrap="none"
                  ellipsis
                  listening={false}
                />
              ))}
          </Layer>
          <AnnotationLayer draft={drawing.draft} />
        </Stage>
        <TextEditor stage={stageSize} />
      </div>
    </div>
  )
}
