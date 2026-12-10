import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AnnotationToolbar } from './AnnotationToolbar'
import { useAnnotationToolStore } from '../store/annotationTool'
import { useAnnotationsStore } from '../store/annotations'
import { trackAnnotationHistory, useAnnotationHistoryStore } from '../store/annotationHistory'
import { useCanvasViewStore } from '../store/canvasView'
import { createRect, createText, DEFAULT_STYLE } from '../lib/annotations'

const rect = createRect('r1', { x: 0, y: 0 }, { x: 10, y: 10 }, { color: '#00aa00', strokeWidth: 6 })

describe('AnnotationToolbar', () => {
  beforeEach(() => {
    useAnnotationToolStore.setState({ tool: 'select', style: DEFAULT_STYLE })
    useAnnotationsStore.setState({ annotations: [], selectedId: null })
    useCanvasViewStore.setState({ scale: 1 })
  })

  afterEach(cleanup)

  it('offers the select tool and all six drawing tools, with select active', () => {
    render(<AnnotationToolbar />)

    const tools = screen.getByRole('group', { name: /annotation tools/i })
    const names = ['Select', 'Rectangle', 'Ellipse', 'Arrow', 'Freehand', 'Text', 'Marker']
    for (const name of names) {
      expect(tools).toContainElement(screen.getByRole('button', { name }))
    }
    expect(screen.getByRole('button', { name: 'Select' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Marker' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('switches the active tool', async () => {
    render(<AnnotationToolbar />)

    await userEvent.click(screen.getByRole('button', { name: 'Arrow' }))

    expect(useAnnotationToolStore.getState().tool).toBe('arrow')
    expect(screen.getByRole('button', { name: 'Arrow' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Select' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('keeps the selection when switching tools (it stays visible with any tool)', async () => {
    useAnnotationsStore.setState({ annotations: [rect], selectedId: 'r1' })
    render(<AnnotationToolbar />)

    await userEvent.click(screen.getByRole('button', { name: 'Rectangle' }))

    expect(useAnnotationsStore.getState().selectedId).toBe('r1')
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled()
  })

  it('sets the color and stroke width for new annotations', async () => {
    render(<AnnotationToolbar />)

    fireEvent.input(screen.getByLabelText('Color'), { target: { value: '#0000ff' } })
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Stroke width' }), '8')

    expect(useAnnotationToolStore.getState().style).toEqual({ color: '#0000ff', strokeWidth: 8 })
  })

  it('shows the selected annotation’s style, and restyles it when changed', async () => {
    useAnnotationsStore.setState({ annotations: [rect], selectedId: 'r1' })
    render(<AnnotationToolbar />)

    expect(screen.getByLabelText('Color')).toHaveValue('#00aa00')
    expect(screen.getByRole('combobox', { name: 'Stroke width' })).toHaveValue('6')

    fireEvent.input(screen.getByLabelText('Color'), { target: { value: '#0000ff' } })
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Stroke width' }), '2')

    expect(useAnnotationsStore.getState().annotations[0]).toMatchObject({
      color: '#0000ff',
      strokeWidth: 2,
    })
  })

  it('shows and sets a selected annotation’s stroke width as it looks on screen', async () => {
    // Drawn at 6 screen px when the canvas was shown at half size: 12 canvas px.
    const wide = { ...rect, strokeWidth: 12 }
    useCanvasViewStore.setState({ scale: 0.5 })
    useAnnotationsStore.setState({ annotations: [wide], selectedId: 'r1' })
    render(<AnnotationToolbar />)

    expect(screen.getByRole('combobox', { name: 'Stroke width' })).toHaveValue('6')

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Stroke width' }), '2')

    expect(useAnnotationsStore.getState().annotations[0]).toMatchObject({ strokeWidth: 4 })
    expect(useAnnotationToolStore.getState().style.strokeWidth).toBe(2)
  })

  it('disables Delete until something is selected, then deletes it', async () => {
    useAnnotationsStore.setState({ annotations: [rect], selectedId: null })
    render(<AnnotationToolbar />)
    const del = screen.getByRole('button', { name: 'Delete' })

    expect(del).toBeDisabled()

    act(() => useAnnotationsStore.getState().select('r1'))
    expect(del).toBeEnabled()

    await userEvent.click(del)

    expect(useAnnotationsStore.getState().annotations).toEqual([])
    expect(del).toBeDisabled()
  })

  describe('stroke width for text (text has no stroke; its size comes from the handles)', () => {
    const strokeWidth = () => screen.getByRole('combobox', { name: 'Stroke width' })
    const note = createText('t1', { x: 0, y: 0 }, 'Note', DEFAULT_STYLE)

    it('is disabled while the text tool is active with nothing selected', () => {
      useAnnotationToolStore.setState({ tool: 'text' })
      render(<AnnotationToolbar />)

      expect(strokeWidth()).toBeDisabled()
    })

    it('is disabled while text is selected, whatever the tool', () => {
      useAnnotationsStore.setState({ annotations: [note], selectedId: 't1' })
      render(<AnnotationToolbar />)

      expect(strokeWidth()).toBeDisabled()
      expect(screen.getByLabelText('Color')).toBeEnabled()
    })

    it('stays enabled for another selected shape while the text tool is active', () => {
      useAnnotationToolStore.setState({ tool: 'text' })
      useAnnotationsStore.setState({ annotations: [rect], selectedId: 'r1' })
      render(<AnnotationToolbar />)

      expect(strokeWidth()).toBeEnabled()
    })
  })

  it('names each icon in a tooltip, with its shortcut where it has one', () => {
    render(<AnnotationToolbar />)

    expect(screen.getByRole('button', { name: 'Freehand' })).toHaveAttribute('title', 'Freehand')
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveAttribute('title', 'Undo (Ctrl+Z)')
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveAttribute('title', 'Delete the selection (Delete)')
  })

  describe('undo and redo', () => {
    let stop: () => void

    beforeEach(() => {
      useAnnotationHistoryStore.setState({ past: [], future: [] })
      stop = trackAnnotationHistory()
    })

    afterEach(() => stop())

    it('are disabled with nothing to undo or redo, but stay focusable', () => {
      render(<AnnotationToolbar />)

      for (const name of ['Undo', 'Redo']) {
        const button = screen.getByRole('button', { name })
        expect(button).toHaveAttribute('aria-disabled', 'true')
        // Not the disabled attribute: that would drop focus when the last step is undone.
        expect(button).not.toBeDisabled()
      }
    })

    it('keep focus on Undo when it undoes the last step', async () => {
      render(<AnnotationToolbar />)
      act(() => useAnnotationsStore.getState().add(rect))
      const undo = screen.getByRole('button', { name: 'Undo' })
      undo.focus()

      await userEvent.keyboard('{Enter}')
      expect(undo).toHaveAttribute('aria-disabled', 'true')
      expect(undo).toHaveFocus()

      await userEvent.keyboard('{Enter}')
      expect(useAnnotationHistoryStore.getState().future).toHaveLength(1)
    })

    it('undo the last change, and redo it', async () => {
      render(<AnnotationToolbar />)
      act(() => useAnnotationsStore.getState().add(rect))
      const undo = screen.getByRole('button', { name: 'Undo' })
      const redo = screen.getByRole('button', { name: 'Redo' })
      expect(undo).toHaveAttribute('aria-disabled', 'false')

      await userEvent.click(undo)
      expect(useAnnotationsStore.getState().annotations).toEqual([])
      expect(undo).toHaveAttribute('aria-disabled', 'true')
      expect(redo).toHaveAttribute('aria-disabled', 'false')

      await userEvent.click(redo)
      expect(useAnnotationsStore.getState().annotations).toEqual([rect])
      expect(redo).toHaveAttribute('aria-disabled', 'true')
    })
  })
})
