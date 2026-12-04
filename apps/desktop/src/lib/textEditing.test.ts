import { describe, expect, it } from 'vitest'
import { createRect, createText, DEFAULT_FONT_SIZE, DEFAULT_STYLE } from './annotations'
import { TEXT_LINE_HEIGHT, textEditorPlacement, textHintPosition } from './textEditing'

const toolStyle = { color: '#0000ff', strokeWidth: 2 }
const rect = createRect('r1', { x: 0, y: 0 }, { x: 10, y: 10 }, DEFAULT_STYLE)
// 48 canvas px: drawn at 24 screen px while the canvas was shown at half size.
const text = { ...createText('t1', { x: 100, y: 60 }, 'Hi', DEFAULT_STYLE), fontSize: 48 }

describe('textEditorPlacement', () => {
  it('places new text at the click, in screen px, at the default size and the tool color', () => {
    const placement = textEditorPlacement({ id: null, at: { x: 100, y: 60 } }, [], toolStyle, 0.5)

    expect(placement).toEqual({ left: 50, top: 30, fontSize: DEFAULT_FONT_SIZE, color: '#0000ff' })
  })

  it('covers existing text exactly, at its displayed size and color', () => {
    const placement = textEditorPlacement({ id: 't1' }, [rect, text], toolStyle, 0.5)

    expect(placement).toEqual({ left: 50, top: 30, fontSize: 24, color: DEFAULT_STYLE.color })
  })

  it('places nothing for an id that is gone or is not text', () => {
    expect(textEditorPlacement({ id: 'missing' }, [rect, text], toolStyle, 1)).toBeNull()
    expect(textEditorPlacement({ id: 'r1' }, [rect, text], toolStyle, 1)).toBeNull()
  })
})

describe('textHintPosition', () => {
  const placement = { left: 50, top: 30, fontSize: 20, color: '#000' }

  it('sits just below a single line, aligned with the text', () => {
    expect(textHintPosition(placement, 'Hello')).toEqual({
      left: 50,
      top: 30 + 20 * TEXT_LINE_HEIGHT + 8,
    })
  })

  it('moves down with each line, empty ones included', () => {
    expect(textHintPosition(placement, 'one\ntwo\n')).toEqual({
      left: 50,
      top: 30 + 3 * 20 * TEXT_LINE_HEIGHT + 8,
    })
  })
})
