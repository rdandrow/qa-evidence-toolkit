/**
 * Where the in-place text editor (an HTML textarea over the canvas) sits, so typing looks
 * like the text it creates or changes. Pure, so the component that renders it stays thin.
 */
import { DEFAULT_FONT_SIZE, type Annotation, type AnnotationStyle, type Point } from './annotations'

/** What the text editor is open on: new text at a canvas point, or existing text. */
export type TextEdit = { id: null; at: Point } | { id: string }

/**
 * The font both the canvas text and the editor use, so the editor matches what it covers
 * (Konva's `Text` defaults: Arial, line height 1, no padding).
 */
export const TEXT_FONT_FAMILY = 'Arial'
export const TEXT_LINE_HEIGHT = 1

/** The editor's position over the Stage and its look, in screen px. */
export interface TextEditorPlacement {
  left: number
  top: number
  fontSize: number
  color: string
}

/**
 * New text opens at the click, at the default size as it looks on screen, in the tool's
 * color. Existing text is covered exactly, at its displayed size. Null when the text being
 * edited is gone.
 */
export function textEditorPlacement(
  editing: TextEdit,
  annotations: readonly Annotation[],
  toolStyle: AnnotationStyle,
  scale: number,
): TextEditorPlacement | null {
  if (editing.id === null) {
    const { at } = editing
    return { left: at.x * scale, top: at.y * scale, fontSize: DEFAULT_FONT_SIZE, color: toolStyle.color }
  }
  const target = annotations.find((a) => a.id === editing.id)
  if (target?.kind !== 'text') return null
  return {
    left: target.x * scale,
    top: target.y * scale,
    fontSize: target.fontSize * scale,
    color: target.color,
  }
}

/** Space between the editor's bottom edge and its hint, in screen px (clears its outline). */
const HINT_GAP = 8

/**
 * Where the key hint goes: under the editor, aligned with its left edge. The editor grows
 * with its content, one line height per line, so the hint moves down as lines are added.
 */
export function textHintPosition(
  placement: TextEditorPlacement,
  draft: string,
): { left: number; top: number } {
  const lines = draft.split('\n').length
  return {
    left: placement.left,
    top: placement.top + lines * placement.fontSize * TEXT_LINE_HEIGHT + HINT_GAP,
  }
}
