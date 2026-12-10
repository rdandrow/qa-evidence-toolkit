import { useEffect, useId, useRef } from 'react'
import { runningOnApple, textEditingHint } from '../lib/shortcuts'
import {
  TEXT_FONT_FAMILY,
  TEXT_LINE_HEIGHT,
  textEditorPlacement,
  textHintPosition,
} from '../lib/textEditing'
import { useAnnotationToolStore } from '../store/annotationTool'
import { useAnnotationsStore } from '../store/annotations'
import { useCanvasViewStore } from '../store/canvasView'
import { useTextEditorStore } from '../store/textEditor'

/**
 * The in-place text editor: a textarea laid over the Stage (its parent must be positioned
 * at the Stage's top-left), styled like the canvas text it creates or covers. Enter or
 * leaving it commits, Shift+Enter adds a line, Escape cancels (see `store/textEditor`). A
 * hint under it names those keys. `stage` is the Stage's displayed size, in screen px.
 */
export function TextEditor({ stage }: { stage: { width: number; height: number } }) {
  const editing = useTextEditorStore((state) => state.editing)
  const draft = useTextEditorStore((state) => state.draft)
  const annotations = useAnnotationsStore((state) => state.annotations)
  const toolStyle = useAnnotationToolStore((state) => state.style)
  const scale = useCanvasViewStore((state) => state.scale)
  const ref = useRef<HTMLTextAreaElement>(null)
  const hintId = useId()

  // Focus with the caret at the end, so typing continues existing text.
  useEffect(() => {
    const field = ref.current
    if (!field) return
    field.focus()
    field.setSelectionRange(field.value.length, field.value.length)
  }, [editing])

  if (!editing) return null
  const placement = textEditorPlacement(editing, annotations, toolStyle, scale)
  if (!placement) return null

  const { setDraft, commit, cancel } = useTextEditorStore.getState()

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    // Enter and Escape during an input-method composition belong to the composition.
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      commit()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      cancel()
    }
  }

  const hint = textHintPosition(placement, draft, stage)

  return (
    <>
      <textarea
        ref={ref}
        aria-label="Annotation text"
        aria-describedby={hintId}
        value={draft}
        rows={1}
        wrap="off"
        spellCheck={false}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        // Switching to another app blurs the field too; the edit stays open for the return.
        onBlur={() => {
          if (document.hasFocus()) commit()
        }}
        // Grows with its content (field-sizing), with no padding or border, so the text sits
        // exactly where the canvas will draw it.
        className="absolute m-0 min-w-[1ch] resize-none overflow-hidden border-0 bg-transparent p-0 whitespace-pre outline-1 outline-offset-2 outline-canvas-outline outline-dashed [field-sizing:content]"
        style={{
          left: placement.left,
          top: placement.top,
          fontSize: placement.fontSize,
          color: placement.color,
          fontFamily: TEXT_FONT_FAMILY,
          lineHeight: TEXT_LINE_HEIGHT,
        }}
      />
      <div
        id={hintId}
        className="pointer-events-none absolute rounded bg-canvas-hint px-1.5 py-0.5 text-note whitespace-nowrap text-canvas-hint-ink"
        style={{ left: hint.left, top: hint.top }}
      >
        {textEditingHint(runningOnApple())}
      </div>
    </>
  )
}
