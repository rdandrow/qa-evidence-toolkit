import { beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, renderHook } from '@testing-library/react'
import { useAnnotationDrawing } from './useAnnotationDrawing'
import { createEllipse, createMarker, createRect, createText, DEFAULT_STYLE } from './annotations'
import type { Tool } from './annotationTools'
import { useAnnotationToolStore } from '../store/annotationTool'
import { useAnnotationsStore } from '../store/annotations'
import { useCanvasViewStore } from '../store/canvasView'
import { useTextEditorStore } from '../store/textEditor'

const style = { color: '#00ff00', strokeWidth: 2 }
const rect = createRect('r1', { x: 0, y: 0 }, { x: 10, y: 10 }, DEFAULT_STYLE)

function setup(tool: Tool) {
  useAnnotationToolStore.setState({ tool, style })
  let n = 0
  return renderHook(() => useAnnotationDrawing(() => `id-${++n}`))
}

const press = (x: number, y: number, hitId: string | null = null, extra = {}) => ({
  at: { x, y },
  hitId,
  onHandle: false,
  button: 0,
  idsUnder: () => (hitId ? [hitId] : []),
  ...extra,
})

const annotations = () => useAnnotationsStore.getState().annotations
const selectedId = () => useAnnotationsStore.getState().selectedId

describe('useAnnotationDrawing', () => {
  beforeEach(() => {
    useAnnotationsStore.setState({ annotations: [rect], selectedId: null })
    useCanvasViewStore.setState({ scale: 1 })
    useTextEditorStore.setState({ editing: null, draft: '' })
  })

  describe('with the select tool', () => {
    it('selects the annotation that was pressed', () => {
      const { result } = setup('select')

      act(() => result.current.onPointerDown(press(5, 5, 'r1')))

      expect(selectedId()).toBe('r1')
    })

    it('clears the selection when empty canvas is pressed', () => {
      useAnnotationsStore.setState({ selectedId: 'r1' })
      const { result } = setup('select')

      act(() => result.current.onPointerDown(press(50, 50, null)))

      expect(selectedId()).toBeNull()
    })

    it('keeps the selection when a resize handle is pressed', () => {
      useAnnotationsStore.setState({ selectedId: 'r1' })
      const { result } = setup('select')

      act(() => result.current.onPointerDown(press(12, 12, null, { onHandle: true })))

      expect(selectedId()).toBe('r1')
    })

    it('never draws', () => {
      const { result } = setup('select')

      act(() => result.current.onPointerDown(press(50, 50, null)))
      act(() => result.current.onPointerMove({ x: 90, y: 90 }))
      act(() => result.current.onPointerUp())

      expect(result.current.draft).toBeNull()
      expect(annotations()).toEqual([rect])
    })
  })

  describe('with a drawing tool', () => {
    it('shows a draft while dragging, then adds the shape on release', () => {
      const { result } = setup('ellipse')

      act(() => result.current.onPointerDown(press(10, 10, null)))
      act(() => result.current.onPointerMove({ x: 50, y: 30 }))

      expect(result.current.draft).toMatchObject({ kind: 'ellipse', radiusX: 20, radiusY: 10 })
      expect(annotations()).toEqual([rect])

      act(() => result.current.onPointerUp())

      expect(result.current.draft).toBeNull()
      expect(annotations()).toEqual([
        rect,
        expect.objectContaining({ id: 'id-1', kind: 'ellipse', x: 30, y: 20, ...style }),
      ])
      // The new shape is selected, so it can be adjusted straight away.
      expect(selectedId()).toBe('id-1')
    })

    it('deselects, then draws, when empty canvas is pressed', () => {
      useAnnotationsStore.setState({ selectedId: 'r1' })
      const { result } = setup('rect')

      act(() => result.current.onPointerDown(press(50, 50)))
      expect(selectedId()).toBeNull()

      act(() => result.current.onPointerMove({ x: 90, y: 90 }))
      expect(result.current.draft).toMatchObject({ kind: 'rect' })
    })

    it('selects a pressed annotation instead of drawing, as in Preview', () => {
      const { result } = setup('rect')

      act(() => result.current.onPointerDown(press(5, 5, 'r1')))
      act(() => result.current.onPointerMove({ x: 40, y: 40 }))
      act(() => result.current.onPointerUp())

      expect(selectedId()).toBe('r1')
      expect(result.current.draft).toBeNull()
      expect(annotations()).toEqual([rect])
    })

    it('leaves the selection to the resize handles when one is pressed', () => {
      useAnnotationsStore.setState({ selectedId: 'r1' })
      const { result } = setup('ellipse')

      act(() => result.current.onPointerDown(press(12, 12, null, { onHandle: true })))
      act(() => result.current.onPointerMove({ x: 40, y: 40 }))
      act(() => result.current.onPointerUp())

      expect(selectedId()).toBe('r1')
      expect(annotations()).toEqual([rect])
    })

    it('adds nothing for a click that never became a drag', () => {
      const { result } = setup('arrow')

      act(() => result.current.onPointerDown(press(10, 10, null)))
      act(() => result.current.onPointerMove({ x: 11, y: 11 }))
      act(() => result.current.onPointerUp())

      expect(annotations()).toEqual([rect])
      expect(result.current.draft).toBeNull()
    })

    it('places numbered markers in sequence', () => {
      useAnnotationsStore.setState({
        annotations: [createMarker('m1', { x: 0, y: 0 }, 1, style)],
      })
      const { result } = setup('marker')

      act(() => result.current.onPointerDown(press(30, 30, null)))
      act(() => result.current.onPointerUp())
      act(() => result.current.onPointerDown(press(60, 30, null)))
      act(() => result.current.onPointerUp())

      expect(annotations().map((a) => a.kind === 'marker' && a.number)).toEqual([1, 2, 3])
    })

    it('ignores moves and releases with no press', () => {
      const { result } = setup('rect')

      act(() => result.current.onPointerMove({ x: 40, y: 40 }))
      act(() => result.current.onPointerUp())

      expect(result.current.draft).toBeNull()
      expect(annotations()).toEqual([rect])
    })

    it('ignores presses with any button but the primary one', () => {
      const { result } = setup('marker')

      act(() => result.current.onPointerDown(press(30, 30, null, { button: 2 })))
      act(() => result.current.onPointerUp())

      expect(annotations()).toEqual([rect])
    })

    it('keeps drawing when the pointer leaves the canvas, finishing on release anywhere', () => {
      const { result } = setup('rect')

      act(() => result.current.onPointerDown(press(0, 0)))
      act(() => result.current.onPointerMove({ x: 40, y: 40 }))
      act(() => {
        fireEvent.pointerUp(window)
      })

      expect(annotations()).toHaveLength(2)
      expect(result.current.draft).toBeNull()
    })

    it('cancels the shape being drawn on Escape', () => {
      const { result } = setup('rect')

      act(() => result.current.onPointerDown(press(0, 0)))
      act(() => result.current.onPointerMove({ x: 40, y: 40 }))
      act(() => {
        fireEvent.keyDown(window, { key: 'Escape' })
      })
      act(() => result.current.onPointerUp())

      expect(annotations()).toEqual([rect])
      expect(result.current.draft).toBeNull()
    })

    it.each([
      ['the pointer is cancelled', () => fireEvent.pointerCancel(window)],
      ['the window loses focus', () => fireEvent.blur(window)],
      // On macOS a Ctrl+click is a primary press, and the menu can swallow its release.
      ['a context menu opens', () => fireEvent.contextMenu(window)],
    ])('drops the gesture when %s', (_, interrupt) => {
      const { result } = setup('rect')

      act(() => result.current.onPointerDown(press(0, 0)))
      act(() => result.current.onPointerMove({ x: 40, y: 40 }))
      act(() => {
        interrupt()
      })
      act(() => result.current.onPointerMove({ x: 60, y: 60 }))
      act(() => result.current.onPointerUp())

      expect(result.current.draft).toBeNull()
      expect(annotations()).toEqual([rect])
    })

    it('stops listening to the window after unmount', () => {
      const { result, unmount } = setup('rect')

      act(() => result.current.onPointerDown(press(0, 0)))
      act(() => result.current.onPointerMove({ x: 40, y: 40 }))
      unmount()
      fireEvent.pointerUp(window)

      expect(annotations()).toEqual([rect])
    })

    it('draws at the current display scale, so sizes look as chosen on screen', () => {
      useCanvasViewStore.setState({ scale: 0.25 })
      const { result } = setup('rect')

      act(() => result.current.onPointerDown(press(0, 0)))
      act(() => result.current.onPointerMove({ x: 40, y: 40 }))
      expect(result.current.draft).toMatchObject({ strokeWidth: style.strokeWidth * 4 })
      act(() => result.current.onPointerUp())

      expect(annotations()[1]).toMatchObject({ strokeWidth: style.strokeWidth * 4 })
    })

    it('drops the gesture on cancel', () => {
      const { result } = setup('rect')

      act(() => result.current.onPointerDown(press(0, 0, null)))
      act(() => result.current.onPointerMove({ x: 40, y: 40 }))
      act(() => result.current.cancel())
      act(() => result.current.onPointerUp())

      expect(result.current.draft).toBeNull()
      expect(annotations()).toEqual([rect])
    })
  })

  describe('with the freehand tool', () => {
    it('follows the whole path, then adds the stroke on release', () => {
      const { result } = setup('freehand')

      act(() => result.current.onPointerDown(press(10, 10, null)))
      act(() => result.current.onPointerMove({ x: 20, y: 15 }))
      act(() => result.current.onPointerMove({ x: 30, y: 10 }))

      expect(result.current.draft).toMatchObject({ kind: 'freehand', points: [0, 0, 10, 5, 20, 0] })

      act(() => result.current.onPointerUp())

      expect(annotations()[1]).toMatchObject({
        id: 'id-1',
        kind: 'freehand',
        x: 10,
        y: 10,
        points: [0, 0, 10, 5, 20, 0],
      })
      expect(selectedId()).toBe('id-1')
    })
  })

  describe('with the text tool', () => {
    const editing = () => useTextEditorStore.getState().editing

    it('opens the text editor where empty canvas was clicked, on release', () => {
      const { result } = setup('text')

      act(() => result.current.onPointerDown(press(30, 40, null)))
      // Not on the press: the press's own focus change would close an editor opened then.
      expect(editing()).toBeNull()

      act(() => result.current.onPointerUp())

      expect(editing()).toEqual({ id: null, at: { x: 30, y: 40 } })
      expect(annotations()).toEqual([rect])
      expect(result.current.draft).toBeNull()
    })

    it.each([
      ['rectangle', rect],
      ['ellipse', createEllipse('e1', { x: 0, y: 0 }, { x: 10, y: 10 }, DEFAULT_STYLE)],
    ])('opens the text editor inside a clicked %s', (_, shape) => {
      useAnnotationsStore.setState({ annotations: [shape] })
      const { result } = setup('text')

      act(() => result.current.onPointerDown(press(5, 6, shape.id)))
      // Selected while pressed, so it can be dragged instead.
      expect(selectedId()).toBe(shape.id)
      expect(editing()).toBeNull()

      act(() => result.current.onPointerUp())

      expect(editing()).toEqual({ id: null, at: { x: 5, y: 6 } })
      expect(annotations()).toEqual([shape])
      // As on empty canvas: a color picked now is for the text, not for the shape.
      expect(selectedId()).toBeNull()
    })

    it('leaves a shape selected, with no editor, when the press became a drag', () => {
      const { result } = setup('text')

      act(() => result.current.onPointerDown(press(5, 5, 'r1')))
      act(() => result.current.onMoveStart('r1'))
      act(() => result.current.onPointerUp())

      expect(selectedId()).toBe('r1')
      expect(editing()).toBeNull()
    })

    it('selects the text a shape was drawn around, instead of starting more text over it', () => {
      const note = createText('t1', { x: 2, y: 2 }, 'Note', DEFAULT_STYLE)
      useAnnotationsStore.setState({ annotations: [note, rect] })
      const { result } = setup('text')

      act(() => result.current.onPointerDown(press(5, 5, 'r1', { idsUnder: () => ['t1', 'r1'] })))
      act(() => result.current.onPointerUp())

      expect(selectedId()).toBe('t1')
      expect(editing()).toBeNull()
    })

    it('only selects a pressed annotation that has no inside', () => {
      useAnnotationsStore.setState({ annotations: [createMarker('m1', { x: 5, y: 5 }, 1, style)] })
      const { result } = setup('text')

      act(() => result.current.onPointerDown(press(5, 5, 'm1')))
      act(() => result.current.onPointerUp())

      expect(selectedId()).toBe('m1')
      expect(editing()).toBeNull()
    })
  })

  describe('what is being dragged', () => {
    it('is a drawing from the first move to the release', () => {
      const { result } = setup('rect')
      act(() => result.current.onPointerDown(press(50, 50)))
      expect(result.current.dragging).toBeNull()

      act(() => result.current.onPointerMove({ x: 90, y: 90 }))
      expect(result.current.dragging).toBe('drawing')

      act(() => result.current.onPointerUp())
      expect(result.current.dragging).toBeNull()
    })

    it('is an annotation from when Konva starts moving it until it stops', () => {
      const { result } = setup('select')
      act(() => result.current.onMoveStart('r1'))
      expect(result.current.dragging).toBe('moving')

      act(() => result.current.onMoveEnd())
      expect(result.current.dragging).toBeNull()
    })

    it('keeps the selection when the drag reported is not of an annotation', () => {
      useAnnotationsStore.setState({ selectedId: 'r1' })
      const { result } = setup('select')

      act(() => result.current.onMoveStart(null))

      expect(selectedId()).toBe('r1')
    })
  })

  describe('a double-click', () => {
    const note = createText('t1', { x: 2, y: 2 }, 'Note', DEFAULT_STYLE)

    it.each<Tool>(['select', 'text', 'rect'])('edits text, even inside a shape drawn around it (%s tool)', (tool) => {
      useAnnotationsStore.setState({ annotations: [note, rect] })
      const { result } = setup(tool)

      act(() => result.current.onDoubleClick(press(5, 5, 'r1', { idsUnder: () => ['r1', 't1'] })))

      expect(useTextEditorStore.getState()).toMatchObject({ editing: { id: 't1' }, draft: 'Note' })
      expect(selectedId()).toBe('t1')
    })

    it('does nothing where there is no text', () => {
      const { result } = setup('select')

      act(() => result.current.onDoubleClick(press(5, 5, 'r1')))

      expect(useTextEditorStore.getState().editing).toBeNull()
    })

    it.each([
      ['on a resize handle that lies over text', { onHandle: true }],
      ['with another button than the primary one', { button: 1 }],
    ])('does nothing %s', (_, extra) => {
      useAnnotationsStore.setState({ annotations: [note, rect], selectedId: 'r1' })
      const { result } = setup('select')

      act(() => result.current.onDoubleClick(press(5, 5, 'r1', { idsUnder: () => ['r1', 't1'], ...extra })))

      expect(useTextEditorStore.getState().editing).toBeNull()
      expect(selectedId()).toBe('r1')
    })
  })

  describe('while text is being edited', () => {
    it.each<Tool>(['text', 'rect', 'select'])(
      'a press on empty canvas (%s tool) only commits the typed text',
      (tool) => {
        useTextEditorStore.getState().startNew({ x: 1, y: 1 })
        useTextEditorStore.getState().setDraft('Hi')
        const { result } = setup(tool)

        act(() => result.current.onPointerDown(press(50, 50, null)))
        act(() => result.current.onPointerMove({ x: 90, y: 90 }))
        act(() => result.current.onPointerUp())

        expect(useTextEditorStore.getState().editing).toBeNull()
        expect(annotations()).toEqual([rect, expect.objectContaining({ kind: 'text', text: 'Hi' })])
        expect(result.current.draft).toBeNull()
      },
    )

    it('ends there on a click inside a shape, keeping the new text selected', () => {
      useTextEditorStore.getState().startNew({ x: 1, y: 1 })
      useTextEditorStore.getState().setDraft('Hi')
      const { result } = setup('text')

      act(() => result.current.onPointerDown(press(5, 5, 'r1')))
      act(() => result.current.onPointerUp())

      expect(useTextEditorStore.getState().editing).toBeNull()
      expect(annotations()).toEqual([rect, expect.objectContaining({ text: 'Hi' })])
      // Not the shape: a Delete or a color picked next is meant for the text.
      expect(selectedId()).toBe(annotations()[1].id)
    })

    it('selects that shape if the press turns into a drag', () => {
      useTextEditorStore.getState().startNew({ x: 1, y: 1 })
      useTextEditorStore.getState().setDraft('Hi')
      const { result } = setup('text')

      act(() => result.current.onPointerDown(press(5, 5, 'r1')))
      act(() => result.current.onMoveStart('r1'))
      act(() => result.current.onPointerUp())

      expect(selectedId()).toBe('r1')
    })

    it('moves a new, still-empty editor to a click inside a shape', () => {
      useTextEditorStore.getState().startNew({ x: 4, y: 4 })
      const { result } = setup('text')

      act(() => result.current.onPointerDown(press(5, 5, 'r1')))
      act(() => result.current.onPointerUp())

      expect(useTextEditorStore.getState().editing).toEqual({ id: null, at: { x: 5, y: 5 } })
      expect(selectedId()).toBeNull()
    })

    it('commits the text and selects a pressed annotation, which Konva then drags', () => {
      useTextEditorStore.getState().startNew({ x: 1, y: 1 })
      useTextEditorStore.getState().setDraft('Hi')
      const { result } = setup('select')

      act(() => result.current.onPointerDown(press(5, 5, 'r1')))
      act(() => result.current.onPointerUp())

      expect(useTextEditorStore.getState().editing).toBeNull()
      expect(selectedId()).toBe('r1')
    })

    it('moves a new, still-empty editor to the next click (so a double-click places it)', () => {
      const { result } = setup('text')
      act(() => result.current.onPointerDown(press(30, 40, null)))
      act(() => result.current.onPointerUp())

      act(() => result.current.onPointerDown(press(31, 41, null)))
      act(() => result.current.onPointerUp())

      expect(useTextEditorStore.getState().editing).toEqual({ id: null, at: { x: 31, y: 41 } })
      expect(annotations()).toEqual([rect])
    })

    it('ends there after deleting existing text that was cleared (a click away)', () => {
      const note = createText('t1', { x: 5, y: 5 }, 'Note', DEFAULT_STYLE)
      useAnnotationsStore.setState({ annotations: [rect, note] })
      useTextEditorStore.getState().startEdit('t1')
      useTextEditorStore.getState().setDraft('')
      const { result } = setup('text')

      act(() => result.current.onPointerDown(press(50, 50, null)))
      act(() => result.current.onPointerUp())

      expect(annotations()).toEqual([rect])
      expect(useTextEditorStore.getState().editing).toBeNull()
    })

    it('lets a press draw with another tool once an empty new editor is dropped', () => {
      useTextEditorStore.getState().startNew({ x: 1, y: 1 })
      const { result } = setup('rect')

      act(() => result.current.onPointerDown(press(50, 50, null)))
      act(() => result.current.onPointerMove({ x: 90, y: 90 }))
      act(() => result.current.onPointerUp())

      expect(useTextEditorStore.getState().editing).toBeNull()
      expect(annotations()).toEqual([rect, expect.objectContaining({ kind: 'rect' })])
    })
  })
})
