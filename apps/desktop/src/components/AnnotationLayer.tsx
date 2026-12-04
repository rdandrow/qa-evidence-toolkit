import { useEffect, useRef } from 'react'
import { Arrow, Circle, Ellipse, Group, Layer, Line, Rect, Text, Transformer } from 'react-konva'
import type Konva from 'konva'
import type { KonvaEventObject } from 'konva/lib/Node'
import type { Annotation } from '../lib/annotations'
import { limitResize, transformerOptions } from '../lib/annotationTools'
import { useAnnotationsStore } from '../store/annotations'
import { useAnnotationToolStore } from '../store/annotationTool'

/** Konva name on each annotation's Group, used to find which annotation a press hit. */
export const ANNOTATION_NAME = 'annotation'

/** Extra hit area around thin strokes (arrows, lines), so they're easy to grab. */
const HIT_STROKE = 12

/**
 * The drawn part of one annotation, at its Group's origin (geometry in the model is
 * relative to the origin, so every kind draws from 0,0).
 */
function Body({ annotation: a }: { annotation: Annotation }) {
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
          hitStrokeWidth={HIT_STROKE}
          {...stroke}
        />
      )
    case 'freehand':
      return (
        <Line
          points={a.points}
          lineCap="round"
          lineJoin="round"
          hitStrokeWidth={HIT_STROKE}
          {...stroke}
        />
      )
    case 'text':
      return <Text text={a.text} fontSize={a.fontSize} fill={a.color} />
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
  const selecting = useAnnotationToolStore((state) => state.tool === 'select')
  const layerRef = useRef<Konva.Layer>(null)
  const transformerRef = useRef<Konva.Transformer>(null)

  // Choosing a drawing tool clears the selection (AnnotationToolbar), so no tool check here.
  const selected = annotations.find((a) => a.id === selectedId)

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
          draggable={selecting}
          listening={selecting}
          onDragEnd={(event) => onDragEnd(a, event)}
          onTransformEnd={(event) => onTransformEnd(a, event)}
        >
          <Body annotation={a} />
        </Group>
      ))}
      {draft && (
        <Group x={draft.x} y={draft.y} listening={false} opacity={0.7}>
          <Body annotation={draft} />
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
