import { useEffect, useRef } from 'react'
import { Arrow, Circle, Ellipse, Group, Layer, Line, Rect, Text, Transformer } from 'react-konva'
import type Konva from 'konva'
import type { KonvaEventObject } from 'konva/lib/Node'
import type { Annotation } from '../lib/annotations'
import { hitStrokeWidth, limitResize, transformerOptions } from '../lib/annotationTools'
import { useAnnotationsStore } from '../store/annotations'
import { useCanvasViewStore } from '../store/canvasView'
import { useTextEditorStore } from '../store/textEditor'
import { TEXT_FONT_FAMILY, TEXT_LINE_HEIGHT } from '../lib/textEditing'
import { NOT_EXPORTED_NAME } from '../lib/canvasExport'

/** Konva name on each annotation's Group, used to find which annotation a press hit. */
export const ANNOTATION_NAME = 'annotation'

/**
 * The drawn part of one annotation, at its Group's origin (geometry in the model is
 * relative to the origin, so every kind draws from 0,0).
 */
function Body({ annotation: a, scale }: { annotation: Annotation; scale: number }) {
  // Strokes scale with the canvas like everything else (sizes are stored in canvas px).
  const stroke = { stroke: a.color, strokeWidth: a.strokeWidth }
  switch (a.kind) {
    case 'rect':
      return <Rect width={a.width} height={a.height} {...stroke} />
    case 'ellipse':
      return <Ellipse radiusX={a.radiusX} radiusY={a.radiusY} {...stroke} />
    case 'arrow':
      return (
        <Arrow
          points={a.points}
          fill={a.color}
          pointerLength={a.strokeWidth * 3}
          pointerWidth={a.strokeWidth * 3}
          hitStrokeWidth={hitStrokeWidth(a.strokeWidth, scale)}
          {...stroke}
        />
      )
    case 'freehand':
      return (
        <Line
          points={a.points}
          lineCap="round"
          lineJoin="round"
          hitStrokeWidth={hitStrokeWidth(a.strokeWidth, scale)}
          {...stroke}
        />
      )
    case 'text':
      // Font and line height match the in-place editor (TextEditor), so editing doesn't shift it.
      return (
        <Text
          text={a.text}
          fontSize={a.fontSize}
          fontFamily={TEXT_FONT_FAMILY}
          lineHeight={TEXT_LINE_HEIGHT}
          fill={a.color}
        />
      )
    case 'marker':
      return (
        <>
          <Circle radius={a.radius} fill={a.color} />
          <Text
            text={String(a.number)}
            x={-a.radius}
            y={-a.radius}
            width={a.radius * 2}
            height={a.radius * 2}
            align="center"
            verticalAlign="middle"
            fontSize={a.radius}
            fontFamily={TEXT_FONT_FAMILY}
            fontStyle="bold"
            fill="#ffffff"
          />
        </>
      )
  }
}

function onDragEnd(a: Annotation, event: KonvaEventObject<DragEvent>) {
  useAnnotationsStore.getState().moveTo(a.id, event.target.x(), event.target.y())
}

/** Double-clicking text, with any tool, edits it in place (as in Preview); other kinds are ignored. */
function onDblClick(a: Annotation) {
  useTextEditorStore.getState().startEdit(a.id)
}

function onTransformEnd(a: Annotation, event: KonvaEventObject<Event>) {
  const node = event.target
  const transform = { x: node.x(), y: node.y(), scaleX: node.scaleX(), scaleY: node.scaleY() }
  // The model now holds the new size; draw it at scale 1 from here on.
  node.scale({ x: 1, y: 1 })
  useAnnotationsStore.getState().transform(a.id, transform)
}

/** The annotation layer: every annotation, the draft being drawn, and the resize handles. */
export function AnnotationLayer({ draft }: { draft: Annotation | null }) {
  const annotations = useAnnotationsStore((state) => state.annotations)
  const selectedId = useAnnotationsStore((state) => state.selectedId)
  const scale = useCanvasViewStore((state) => state.scale)
  // Text being edited is hidden (the editor covers it), and has no resize handles meanwhile.
  const editingId = useTextEditorStore((state) => state.editing?.id ?? null)
  const layerRef = useRef<Konva.Layer>(null)
  const transformerRef = useRef<Konva.Transformer>(null)

  // Annotations can be grabbed with any tool (see useAnnotationDrawing), so the selection
  // and its handles show whatever tool is active.
  const selected = annotations.find((a) => a.id === selectedId && a.id !== editingId)

  useEffect(() => {
    const node = selected ? layerRef.current?.findOne(`#${selected.id}`) : undefined
    transformerRef.current?.nodes(node ? [node] : [])
  }, [selected])

  return (
    <Layer ref={layerRef}>
      {annotations.map((a) => (
        <Group
          key={a.id}
          id={a.id}
          name={ANNOTATION_NAME}
          x={a.x}
          y={a.y}
          draggable
          visible={a.id !== editingId}
          onDblClick={() => onDblClick(a)}
          onDblTap={() => onDblClick(a)}
          onDragEnd={(event) => onDragEnd(a, event)}
          onTransformEnd={(event) => onTransformEnd(a, event)}
        >
          <Body annotation={a} scale={scale} />
        </Group>
      ))}
      {draft && (
        // A shape still being drawn isn't part of an export.
        <Group x={draft.x} y={draft.y} name={NOT_EXPORTED_NAME} listening={false} opacity={0.7}>
          <Body annotation={draft} scale={scale} />
        </Group>
      )}
      {selected && (
        <Transformer
          ref={transformerRef}
          {...transformerOptions(selected.kind)}
          boundBoxFunc={limitResize}
        />
      )}
    </Layer>
  )
}
