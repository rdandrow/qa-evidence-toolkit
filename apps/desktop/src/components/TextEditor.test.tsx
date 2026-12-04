import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TextEditor } from './TextEditor'
import { createText, DEFAULT_FONT_SIZE, DEFAULT_STYLE } from '../lib/annotations'
import { TEXT_FONT_FAMILY } from '../lib/textEditing'
import { useAnnotationToolStore } from '../store/annotationTool'
import { useAnnotationsStore } from '../store/annotations'
import { useCanvasViewStore } from '../store/canvasView'
import { useTextEditorStore } from '../store/textEditor'

// The Stage as displayed, in screen px.
const STAGE = { width: 1000, height: 600 }
const toolStyle = { color: '#0000ff', strokeWidth: 2 }
const note = createText('t1', { x: 20, y: 40 }, 'Before', DEFAULT_STYLE)

const editor = () => useTextEditorStore.getState()
const annotations = () => useAnnotationsStore.getState().annotations
const field = () => screen.getByRole('textbox', { name: 'Annotation text' })

describe('TextEditor', () => {
  beforeEach(() => {
    useTextEditorStore.setState({ editing: null, draft: '' })
    useAnnotationsStore.setState({ annotations: [note], selectedId: null })
    useAnnotationToolStore.setState({ tool: 'text', style: toolStyle })
    useCanvasViewStore.setState({ scale: 0.5 })
  })

  afterEach(cleanup)

  it('renders nothing while no text is being edited', () => {
    render(<TextEditor stage={STAGE} />)

    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('opens focused at the click, sized and colored like the text it will create', () => {
    act(() => editor().startNew({ x: 100, y: 60 }))
    render(<TextEditor stage={STAGE} />)

    expect(field()).toHaveFocus()
    expect(field()).toHaveStyle({
      left: '50px',
      top: '30px',
      fontSize: `${DEFAULT_FONT_SIZE}px`,
      color: '#0000ff',
      fontFamily: TEXT_FONT_FAMILY,
    })
  })

  it('shows which keys finish and add a line, just below the text, and describes the field with it', async () => {
    act(() => editor().startNew({ x: 100, y: 60 }))
    render(<TextEditor stage={STAGE} />)

    const hint = screen.getByText('Enter to finish · Shift+Enter for a new line')
    expect(field()).toHaveAccessibleDescription(hint.textContent!)
    expect(hint).toHaveStyle({ left: '50px', top: `${30 + DEFAULT_FONT_SIZE + 8}px` })

    await userEvent.type(field(), 'one{Shift>}{Enter}{/Shift}two')
    expect(hint).toHaveStyle({ top: `${30 + 2 * DEFAULT_FONT_SIZE + 8}px` })
  })

  it('hides the hint when the editor closes', async () => {
    act(() => editor().startNew({ x: 0, y: 0 }))
    render(<TextEditor stage={STAGE} />)

    await userEvent.type(field(), 'Hi{Enter}')

    expect(screen.queryByText(/to finish/)).toBeNull()
  })

  it('adds the typed text on Enter', async () => {
    act(() => editor().startNew({ x: 100, y: 60 }))
    render(<TextEditor stage={STAGE} />)

    await userEvent.type(field(), 'Hello{Enter}')

    expect(annotations().at(-1)).toMatchObject({ kind: 'text', text: 'Hello', x: 100, y: 60 })
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('adds a line break on Shift+Enter instead of committing', async () => {
    act(() => editor().startNew({ x: 0, y: 0 }))
    render(<TextEditor stage={STAGE} />)

    await userEvent.type(field(), 'one{Shift>}{Enter}{/Shift}two')

    expect(field()).toHaveValue('one\ntwo')
    expect(annotations()).toEqual([note])
  })

  it('does not commit on an Enter that ends an input-method composition', () => {
    act(() => editor().startNew({ x: 0, y: 0 }))
    render(<TextEditor stage={STAGE} />)

    fireEvent.change(field(), { target: { value: 'にほん' } })
    fireEvent.keyDown(field(), { key: 'Enter', isComposing: true })

    expect(editor().editing).not.toBeNull()
  })

  it('drops new text on Escape', async () => {
    act(() => editor().startNew({ x: 0, y: 0 }))
    render(<TextEditor stage={STAGE} />)

    await userEvent.type(field(), 'Hello{Escape}')

    expect(annotations()).toEqual([note])
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('commits when focus leaves it (a click elsewhere)', async () => {
    act(() => editor().startNew({ x: 0, y: 0 }))
    render(<TextEditor stage={STAGE} />)

    await userEvent.type(field(), 'Hello')
    act(() => field().blur())

    expect(annotations().at(-1)).toMatchObject({ kind: 'text', text: 'Hello' })
  })

  it('stays open when the window loses focus (switching apps), keeping what was typed', async () => {
    act(() => editor().startEdit('t1'))
    render(<TextEditor stage={STAGE} />)
    await userEvent.clear(field())
    const hasFocus = vi.spyOn(document, 'hasFocus').mockReturnValue(false)

    act(() => field().blur())

    hasFocus.mockRestore()
    expect(editor().editing).toEqual({ id: 't1' })
    expect(editor().draft).toBe('')
    expect(annotations()).toEqual([note])
  })

  it('does not cancel on an Escape that backs out of an input-method composition', () => {
    act(() => editor().startNew({ x: 0, y: 0 }))
    render(<TextEditor stage={STAGE} />)

    fireEvent.change(field(), { target: { value: 'にほん' } })
    fireEvent.keyDown(field(), { key: 'Escape', isComposing: true })

    expect(editor().editing).not.toBeNull()
    expect(editor().draft).toBe('にほん')
  })

  describe('on existing text', () => {
    it('covers it, showing its text, at its displayed size and color', () => {
      act(() => editor().startEdit('t1'))
      render(<TextEditor stage={STAGE} />)

      expect(field()).toHaveValue('Before')
      expect(field()).toHaveStyle({
        left: '10px',
        top: '20px',
        fontSize: `${DEFAULT_FONT_SIZE * 0.5}px`,
        color: DEFAULT_STYLE.color,
      })
    })

    it('puts the caret at the end, so typing continues the text', () => {
      act(() => editor().startEdit('t1'))
      render(<TextEditor stage={STAGE} />)

      expect(field()).toHaveFocus()
      expect(field()).toHaveProperty('selectionStart', 'Before'.length)
      expect(field()).toHaveProperty('selectionEnd', 'Before'.length)
    })

    it('changes it on Enter', async () => {
      act(() => editor().startEdit('t1'))
      render(<TextEditor stage={STAGE} />)

      await userEvent.clear(field())
      await userEvent.type(field(), 'After{Enter}')

      expect(annotations()).toEqual([{ ...note, text: 'After' }])
    })

    it('leaves it unchanged on Escape', async () => {
      act(() => editor().startEdit('t1'))
      render(<TextEditor stage={STAGE} />)

      await userEvent.type(field(), ' and more{Escape}')

      expect(annotations()).toEqual([note])
    })
  })
})
