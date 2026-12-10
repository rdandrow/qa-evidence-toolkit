import { Stage, Layer, Rect, Image as KonvaImage, Text as KonvaText } from 'react-konva'
import { useImageSlotsStore } from '../store/imageSlots'
import { useLayoutModeStore } from '../store/layoutMode'
import { displayScale, labelMetrics } from '../lib/layout'
import { dropOnSlot } from '../lib/slotDrop'
import { emptySlotAt, EMPTY_SLOT_PROMPT, everyImageDecoded, layoutSlots } from '../lib/slots'
import { CANVAS_BACKGROUND } from '../lib/canvasExport'
import { ANNOTATION_NAME, clampPoint, cursorFor, kindOf } from '../lib/annotationTools'
import { useHtmlImage } from '../lib/useHtmlImage'
import { useAnnotationDrawing, type CanvasPress } from '../lib/useAnnotationDrawing'
import { useAvailableSize } from '../lib/useAvailableSize'
import type { AnnotationKind } from '../lib/annotations'
import { useAnnotationToolStore } from '../store/annotationTool'
import { useAnnotationsStore } from '../store/annotations'
import { useCanvasViewStore } from '../store/canvasView'
import { useSlotLabelsStore } from '../store/slotLabels'
import { TEXT_FONT_FAMILY } from '../lib/textEditing'
import { setExportStage } from '../store/comparisonExport'
import { Fragment, useEffect, useRef, useState, type DragEvent } from 'react'
import type Konva from 'konva'
import { AnnotationLayer } from './AnnotationLayer'
import { TextEditor } from './TextEditor'
import type { KonvaEventObject } from 'konva/lib/Node'

const LABEL_COLOR = '#171717'
const EMPTY_PANEL_COLOR = '#f5f5f5'
const EMPTY_PANEL_TEXT_COLOR = '#525252'

/** The share of the window height the canvas may take, leaving room for the controls. */
const MAX_HEIGHT_FRACTION = 0.75

export function ComparisonCanvas() {
  const slots = useImageSlotsStore((state) => state.slots)
  const mode = useLayoutModeStore((state) => state.mode)
  const labels = useSlotLabelsStore((state) => state.labels)
  // One per slot there can be: hooks can't be called in a loop over the slots on the page.
  const decoded = {
    A: useHtmlImage(slots.A?.dataUrl ?? null),
    B: useHtmlImage(slots.B?.dataUrl ?? null),
    C: useHtmlImage(slots.C?.dataUrl ?? null),
    D: useHtmlImage(slots.D?.dataUrl ?? null),
  }
  const drawing = useAnnotationDrawing()
  const tool = useAnnotationToolStore((state) => state.tool)
  const [over, setOver] = useState<AnnotationKind | null>(null)
  const stageRef = useRef<Konva.Stage>(null)
  const [measureRef, available] = useAvailableSize()
  const setViewScale = useCanvasViewStore((state) => state.setScale)

  const laidOut = layoutSlots(slots, mode, labels)
  const layout = laidOut?.layout ?? null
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

  // Export, copy and the finding stub draw from this Stage, once every image is decoded:
  // a new or replaced image is decoded after the layout already has its size, and an
  // export then would have an empty cell. Until then they say there's nothing to export.
  const imagesDrawn = everyImageDecoded(slots, decoded)
  useEffect(() => {
    if (!imagesDrawn) return
    setExportStage(stageRef.current)
    return () => setExportStage(null)
  }, [imagesDrawn])

  if (!laidOut || !layout) return null

  // Konva events -> canvas points. The relative position undoes the display scale, so
  // annotations are stored in native canvas coordinates.
  const annotationId = (node: Konva.Node) => node.findAncestor(`.${ANNOTATION_NAME}`, true)?.id() ?? null
  const hitId = (event: KonvaEventObject<unknown>) => annotationId(event.target)

  function idsUnderPointer(): string[] {
    const stage = stageRef.current
    const at = stage?.getPointerPosition()
    if (!stage || !at) return []
    return stage.getAllIntersections(at).flatMap((node) => annotationId(node) ?? [])
  }

  /** A press or a double-click as the drawing hook takes it, or null with no pointer position. */
  function canvasPress(event: KonvaEventObject<MouseEvent | TouchEvent>): CanvasPress | null {
    const at = stageRef.current?.getRelativePointerPosition()
    if (!at) return null
    return {
      at,
      hitId: hitId(event),
      idsUnder: idsUnderPointer,
      onHandle: Boolean(event.target.findAncestor('Transformer')),
      // A touch has no button: it counts as the primary one.
      button: 'button' in event.evt ? event.evt.button : 0,
    }
  }

  function onPointerDown(event: KonvaEventObject<PointerEvent>) {
    const press = canvasPress(event)
    if (press) drawing.onPointerDown(press)
  }

  function onDoubleClick(event: KonvaEventObject<MouseEvent | TouchEvent>) {
    const press = canvasPress(event)
    if (press) drawing.onDoubleClick(press)
  }

  // Files dropped on an empty panel go to its slot. A drop anywhere else on the canvas is
  // ignored here, and `useStrayIntake` says where it should go.
  function onDragOver(event: DragEvent<HTMLDivElement>) {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault()
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    if (!laidOut || event.dataTransfer.files.length === 0) return
    const { left, top } = event.currentTarget.getBoundingClientRect()
    const slot = emptySlotAt(laidOut, { x: (event.clientX - left) / scale, y: (event.clientY - top) / scale })
    if (!slot) return
    event.preventDefault()
    dropOnSlot(slot, event.dataTransfer)
  }

  // Over the canvas, moves only update the hover cursor; drawing moves come from the window.
  function onPointerMove(event: KonvaEventObject<PointerEvent>) {
    setOver(kindOf(hitId(event), useAnnotationsStore.getState().annotations))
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
      <div className="relative" data-testid="comparison-canvas" onDragOver={onDragOver} onDrop={onDrop}>
        <Stage
          ref={stageRef}
          width={stageSize.width}
          height={stageSize.height}
          scaleX={scale}
          scaleY={scale}
          className="shadow-sm outline outline-1 outline-line"
          style={{ cursor: cursorFor(tool, over, drawing.dragging) }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onDragStart={(event) => drawing.onMoveStart(hitId(event))}
          onDragEnd={drawing.onMoveEnd}
          onDblClick={onDoubleClick}
          onDblTap={onDoubleClick}
        >
          <Layer>
            <Rect x={0} y={0} width={layout.canvas.width} height={layout.canvas.height} fill={CANVAS_BACKGROUND} />
            {laidOut.ids.map((id, i) => {
              const image = decoded[id]
              const rect = layout.images[i]
              if (rect) return image && <KonvaImage key={id} image={image} {...rect} />
              // A missing image's panel: where it will go. An export leaves it out.
              const cell = layout.cells[i]
              return (
                <Fragment key={id}>
                  <Rect {...cell} fill={EMPTY_PANEL_COLOR} />
                  <KonvaText
                    {...cell}
                    text={EMPTY_SLOT_PROMPT}
                    fontSize={labelMetrics(cell.height).fontSize}
                    padding={labelMetrics(cell.height).padding}
                    fontFamily={TEXT_FONT_FAMILY}
                    fill={EMPTY_PANEL_TEXT_COLOR}
                    align="center"
                    verticalAlign="middle"
                    listening={false}
                  />
                </Fragment>
              )
            })}
            {/* Each image's label, in the band the layout reserves above it. Part of the canvas,
                so part of an export. One line, cut with an ellipsis if it's wider than the image. */}
            {layout.labels &&
              layout.labels.areas.map((label, index) => (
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
