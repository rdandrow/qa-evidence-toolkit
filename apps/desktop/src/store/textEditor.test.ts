import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createRect, createText, DEFAULT_FONT_SIZE, DEFAULT_STYLE } from '../lib/annotations'
import { useAnnotationToolStore } from './annotationTool'
import { useAnnotationsStore } from './annotations'
import { useCanvasViewStore } from './canvasView'
import { useTextEditorStore } from './textEditor'

const style = { color: '#0000ff', strokeWidth: 2 }
const rect = createRect('r1', { x: 0, y: 0 }, { x: 10, y: 10 }, DEFAULT_STYLE)
const text = createText('t1', { x: 5, y: 5 }, 'Before', DEFAULT_STYLE)

const editor = () => useTextEditorStore.getState()
const annotations = () => useAnnotationsStore.getState().annotations
const selectedId = () => useAnnotationsStore.getState().selectedId
const newId = () => 'new-1'

describe('useTextEditorStore', () => {
  beforeEach(() => {
    useTextEditorStore.setState({ editing: null, draft: '' })
    useAnnotationsStore.setState({ annotations: [rect, text], selectedId: null })
    useAnnotationToolStore.setState({ tool: 'text', style })
    useCanvasViewStore.setState({ scale: 1 })
  })

  it('starts idle', () => {
    expect(editor().editing).toBeNull()
    expect(editor().draft).toBe('')
  })

  describe('new text', () => {
    it('opens an empty editor at the clicked point', () => {
      editor().startNew({ x: 30, y: 40 })

      expect(editor().editing).toEqual({ id: null, at: { x: 30, y: 40 } })
      expect(editor().draft).toBe('')
    })

    it('adds the typed text on commit, in the tool style, and selects it', () => {
      editor().startNew({ x: 30, y: 40 })
      editor().setDraft('Hello')

      editor().commit(newId)

      expect(annotations().at(-1)).toEqual(createText('new-1', { x: 30, y: 40 }, 'Hello', style))
      expect(selectedId()).toBe('new-1')
      expect(editor().editing).toBeNull()
      expect(editor().draft).toBe('')
    })

    it('sizes the text as chosen on screen, in canvas pixels', () => {
      useCanvasViewStore.setState({ scale: 0.5 })
      editor().startNew({ x: 30, y: 40 })
      editor().setDraft('Hello')

      editor().commit(newId)

      const added = annotations().at(-1)
      expect(added).toMatchObject({ kind: 'text', fontSize: DEFAULT_FONT_SIZE / 0.5 })
    })

    it('drops trailing blank lines and spaces, which would make its box too tall', () => {
      editor().startNew({ x: 0, y: 0 })
      editor().setDraft('  Bug here \n\n')

      editor().commit(newId)

      expect(annotations().at(-1)).toMatchObject({ text: '  Bug here' })
    })

    it('keeps line breaks in the text', () => {
      editor().startNew({ x: 0, y: 0 })
      editor().setDraft('one\ntwo')

      editor().commit(newId)

      expect(annotations().at(-1)).toMatchObject({ text: 'one\ntwo' })
    })

    it.each(['', '   ', '\n'])('adds nothing when committed with no text (%j)', (draft) => {
      editor().startNew({ x: 30, y: 40 })
      editor().setDraft(draft)

      editor().commit(newId)

      expect(annotations()).toEqual([rect, text])
      expect(editor().editing).toBeNull()
    })

    it('adds nothing on cancel', () => {
      editor().startNew({ x: 30, y: 40 })
      editor().setDraft('Hello')

      editor().cancel()

      expect(annotations()).toEqual([rect, text])
      expect(editor().editing).toBeNull()
      expect(editor().draft).toBe('')
    })
  })

  describe('existing text', () => {
    it('opens the editor on it with its text, and selects it', () => {
      editor().startEdit('t1')

      expect(editor().editing).toEqual({ id: 't1' })
      expect(editor().draft).toBe('Before')
      expect(selectedId()).toBe('t1')
    })

    it('ignores an id that is not text, or unknown', () => {
      const listener = vi.fn()
      const unsubscribe = useTextEditorStore.subscribe(listener)

      editor().startEdit('r1')
      editor().startEdit('missing')

      unsubscribe()
      expect(listener).not.toHaveBeenCalled()
      expect(selectedId()).toBeNull()
    })

    it('changes the text on commit and keeps it selected', () => {
      editor().startEdit('t1')
      editor().setDraft('After')

      editor().commit(newId)

      expect(annotations()).toEqual([rect, { ...text, text: 'After' }])
      expect(selectedId()).toBe('t1')
      expect(editor().editing).toBeNull()
    })

    it('deletes the text when committed empty', () => {
      editor().startEdit('t1')
      editor().setDraft('  ')

      editor().commit(newId)

      expect(annotations()).toEqual([rect])
      expect(selectedId()).toBeNull()
    })

    it('changes nothing when committed with the same text', () => {
      editor().startEdit('t1')
      const listener = vi.fn()
      const unsubscribe = useAnnotationsStore.subscribe(listener)

      editor().commit(newId)

      unsubscribe()
      expect(listener).not.toHaveBeenCalled()
    })

    it('trims trailing blank lines from edited text too', () => {
      editor().startEdit('t1')
      editor().setDraft('After\n')

      editor().commit(newId)

      expect(annotations()).toEqual([rect, { ...text, text: 'After' }])
    })

    it('leaves the text unchanged on cancel', () => {
      editor().startEdit('t1')
      editor().setDraft('After')

      editor().cancel()

      expect(annotations()).toEqual([rect, text])
      expect(editor().editing).toBeNull()
    })
  })

  it('commits the open edit before starting another', () => {
    editor().startEdit('t1')
    editor().setDraft('After')

    editor().startNew({ x: 1, y: 2 })

    expect(annotations()).toEqual([rect, { ...text, text: 'After' }])
    expect(editor().editing).toEqual({ id: null, at: { x: 1, y: 2 } })
    expect(editor().draft).toBe('')
  })

  it('does nothing on commit or cancel when idle', () => {
    const listener = vi.fn()
    const unsubscribe = useTextEditorStore.subscribe(listener)
    const before = annotations()

    editor().commit(newId)
    editor().cancel()

    unsubscribe()
    expect(listener).not.toHaveBeenCalled()
    expect(annotations()).toBe(before)
  })
})
