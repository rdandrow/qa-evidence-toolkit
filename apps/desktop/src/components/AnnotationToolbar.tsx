import { useAnnotationToolStore } from '../store/annotationTool'
import { useAnnotationsStore } from '../store/annotations'
import { useAnnotationHistoryStore } from '../store/annotationHistory'
import { useCanvasViewStore } from '../store/canvasView'
import { nearestOption, type Tool } from '../lib/annotationTools'
import type { ReactNode } from 'react'
import { ShortcutsHelp } from './ShortcutsHelp'

const TOOLS: { tool: Tool; label: string }[] = [
  { tool: 'select', label: 'Select' },
  { tool: 'rect', label: 'Rectangle' },
  { tool: 'ellipse', label: 'Ellipse' },
  { tool: 'arrow', label: 'Arrow' },
  { tool: 'freehand', label: 'Freehand' },
  { tool: 'text', label: 'Text' },
  { tool: 'marker', label: 'Marker' },
]

// Placeholder choices until the owner picks them (listed in the PR).
const STROKE_WIDTHS = [2, 4, 6, 8]

const buttonClass =
  'rounded border border-neutral-300 px-2 py-1 text-sm aria-pressed:border-neutral-900 aria-pressed:bg-neutral-900 aria-pressed:text-white disabled:opacity-40 aria-disabled:opacity-40'

/** `children` go at the end of the toolbar, before the shortcuts button (the export controls). */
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
    <div className="flex flex-wrap items-center gap-3 text-sm text-neutral-700">
      <div role="group" aria-label="Annotation tools" className="flex gap-1">
        {TOOLS.map((option) => (
          <button
            key={option.tool}
            type="button"
            aria-pressed={tool === option.tool}
            onClick={() => setTool(option.tool)}
            className={buttonClass}
          >
            {option.label}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2">
        Color
        <input
          type="color"
          value={color}
          onChange={(event) => changeColor(event.target.value)}
          className="h-7 w-10 cursor-pointer rounded border border-neutral-300"
        />
      </label>
      <label className="flex items-center gap-2">
        Stroke width
        <select
          value={strokeWidth}
          disabled={isText}
          onChange={(event) => changeStrokeWidth(Number(event.target.value))}
          className="rounded border border-neutral-300 bg-white px-2 py-1 text-sm disabled:opacity-40"
        >
          {STROKE_WIDTHS.map((width) => (
            <option key={width} value={width}>
              {width}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={!selected}
        onClick={() => selected && remove(selected.id)}
        className={buttonClass}
      >
        Delete
      </button>
      <div role="group" aria-label="History" className="flex gap-1">
        {/* aria-disabled, not disabled: a disabled button drops focus when the last step
            is undone or redone. With nothing to undo or redo, a click changes nothing. */}
        <button
          type="button"
          aria-disabled={!canUndo}
          onClick={undo}
          className={buttonClass}
        >
          Undo
        </button>
        <button
          type="button"
          aria-disabled={!canRedo}
          onClick={redo}
          className={buttonClass}
        >
          Redo
        </button>
      </div>
      {children}
      <ShortcutsHelp />
    </div>
  )
}
