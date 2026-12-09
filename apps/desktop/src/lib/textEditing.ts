/**
 * Where the in-place text editor (an HTML textarea over the canvas) sits, so typing looks
 * like the text it creates or changes. Pure, so the component that renders it stays thin.
 */
import { DEFAULT_FONT_SIZE, type Annotation, type AnnotationStyle, type Point } from './annotations'
import { CANVAS_FONT_FAMILY } from './canvasFont'

/** What the text editor is open on: new text at a canvas point, or existing text. */
export type TextEdit = { id: null; at: Point } | { id: string }

/**
 * The font both the canvas text and the editor use, so the editor matches what it covers:
 * the bundled canvas font, with line height 1 and no padding.
 */
export const TEXT_FONT_FAMILY = CANVAS_FONT_FAMILY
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

/** Space between the editor and its hint, in screen px (clears the editor's outline). */
const HINT_GAP = 8

/**
 * The hint's size in screen px, a little over what it renders at (one line of small text),
 * so it can be kept inside the canvas without measuring it.
 */
export const HINT_SIZE = { width: 260, height: 20 }

/**
 * Where the key hint goes, in screen px: under the editor, aligned with its left edge. The
 * editor grows with its content, one line height per line, so the hint moves down as lines
 * are added. It stays inside the Stage (`stage`, its displayed size): above the editor when
 * there's no room below, and shifted left near the right edge.
 */
export function textHintPosition(
  placement: TextEditorPlacement,
  draft: string,
  stage: { width: number; height: number },
): { left: number; top: number } {
  const lines = draft.split('\n').length
  const below = placement.top + lines * placement.fontSize * TEXT_LINE_HEIGHT + HINT_GAP
  const top =
    below + HINT_SIZE.height <= stage.height ? below : placement.top - HINT_GAP - HINT_SIZE.height
  const left = Math.max(0, Math.min(placement.left, stage.width - HINT_SIZE.width))
  return { left, top }
}
