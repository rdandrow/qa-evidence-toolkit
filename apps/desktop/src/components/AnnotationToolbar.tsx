import { useAnnotationToolStore } from '../store/annotationTool'
import { useAnnotationsStore } from '../store/annotations'
import { useAnnotationHistoryStore } from '../store/annotationHistory'
import { useCanvasViewStore } from '../store/canvasView'
import { nearestOption, type Tool } from '../lib/annotationTools'
import { runningOnApple, withShortcut } from '../lib/shortcuts'
import type { ReactNode } from 'react'
import { Button } from './Button'
import {
  ArrowIcon,
  DeleteIcon,
  EllipseIcon,
  FreehandIcon,
  MarkerIcon,
  RectangleIcon,
  RedoIcon,
  SelectIcon,
  StrokeWidthIcon,
  TextIcon,
  UndoIcon,
} from './icons'
import { Select } from './Select'

const TOOLS: { tool: Tool; label: string; Icon: () => ReactNode }[] = [
  { tool: 'select', label: 'Select', Icon: SelectIcon },
  { tool: 'rect', label: 'Rectangle', Icon: RectangleIcon },
  { tool: 'ellipse', label: 'Ellipse', Icon: EllipseIcon },
  { tool: 'arrow', label: 'Arrow', Icon: ArrowIcon },
  { tool: 'freehand', label: 'Freehand', Icon: FreehandIcon },
  { tool: 'text', label: 'Text', Icon: TextIcon },
  { tool: 'marker', label: 'Marker', Icon: MarkerIcon },
]

// Placeholder choices until the owner picks them (listed in the PR).
const STROKE_WIDTHS = [2, 4, 6, 8]

const Divider = () => <span aria-hidden="true" className="h-5 w-px bg-line" />

/** `children` go at the end of the toolbar (the normalization mode and the export controls). */
export function AnnotationToolbar({ children }: { children?: ReactNode }) {
  const tool = useAnnotationToolStore((state) => state.tool)
  const toolStyle = useAnnotationToolStore((state) => state.style)
  const setTool = useAnnotationToolStore((state) => state.setTool)
  const setColor = useAnnotationToolStore((state) => state.setColor)
  const setStrokeWidth = useAnnotationToolStore((state) => state.setStrokeWidth)
  const selected = useAnnotationsStore((state) =>
    state.annotations.find((a) => a.id === state.selectedId),
  )
  const restyle = useAnnotationsStore((state) => state.restyle)
  const remove = useAnnotationsStore((state) => state.remove)
  const scale = useCanvasViewStore((state) => state.scale)
  const canUndo = useAnnotationHistoryStore((state) => state.past.length > 0)
  const canRedo = useAnnotationHistoryStore((state) => state.future.length > 0)
  const undo = useAnnotationHistoryStore((state) => state.undo)
  const redo = useAnnotationHistoryStore((state) => state.redo)

  const apple = runningOnApple()

  // With a selection, the controls show and change its style; new shapes follow along.
  // Stroke widths are chosen as they look on screen; annotations store canvas pixels.
  const color = selected ? selected.color : toolStyle.color
  const strokeWidth = selected
    ? nearestOption(selected.strokeWidth * scale, STROKE_WIDTHS)
    : toolStyle.strokeWidth

  // Text has no stroke (its size comes from the resize handles), so the width doesn't apply
  // to the text tool or to selected text.
  const isText = selected ? selected.kind === 'text' : tool === 'text'

  function changeColor(color: string) {
    setColor(color)
    if (selected) restyle(selected.id, { color })
  }

  function changeStrokeWidth(strokeWidth: number) {
    setStrokeWidth(strokeWidth)
    if (selected) restyle(selected.id, { strokeWidth: strokeWidth / scale })
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-surface px-6 py-2 text-ui">
      <div role="group" aria-label="Annotation tools" className="flex gap-0.5">
        {TOOLS.map(({ tool: value, label, Icon }) => (
          <Button
            key={value}
            variant="quiet"
            icon
            aria-label={label}
            aria-pressed={tool === value}
            onClick={() => setTool(value)}
          >
            <Icon />
          </Button>
        ))}
      </div>
      <Divider />
      <label title="Color" className="flex items-center">
        <span className="sr-only">Color</span>
        <input
          type="color"
          value={color}
          onChange={(event) => changeColor(event.target.value)}
          className="h-control w-9 cursor-pointer rounded-control border border-control-line bg-raised p-0.5"
        />
      </label>
      <label title="Stroke width" className="flex items-center gap-1.5">
        <StrokeWidthIcon />
        <span className="sr-only">Stroke width</span>
        <Select
          value={strokeWidth}
          disabled={isText}
          onChange={(event) => changeStrokeWidth(Number(event.target.value))}
        >
          {STROKE_WIDTHS.map((width) => (
            <option key={width} value={width}>
              {width} px
            </option>
          ))}
        </Select>
      </label>
      <Divider />
      <div role="group" aria-label="History" className="flex gap-0.5">
        {/* aria-disabled, not disabled: a disabled button drops focus when the last step
            is undone or redone. With nothing to undo or redo, a click changes nothing. */}
        <Button
          variant="quiet"
          icon
          aria-label="Undo"
          title={withShortcut('Undo', apple)}
          aria-disabled={!canUndo}
          onClick={undo}
        >
          <UndoIcon />
        </Button>
        <Button
          variant="quiet"
          icon
          aria-label="Redo"
          title={withShortcut('Redo', apple)}
          aria-disabled={!canRedo}
          onClick={redo}
        >
          <RedoIcon />
        </Button>
      </div>
      <Button
        variant="quiet"
        icon
        aria-label="Delete"
        title={withShortcut('Delete the selection', apple)}
        disabled={!selected}
        onClick={() => selected && remove(selected.id)}
      >
        <DeleteIcon />
      </Button>
      <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2">{children}</div>
    </div>
  )
}
