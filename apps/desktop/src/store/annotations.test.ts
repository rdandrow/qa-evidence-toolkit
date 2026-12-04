import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createArrow,
  createMarker,
  createRect,
  createText,
  DEFAULT_STYLE,
} from '../lib/annotations'
import { useAnnotationsStore } from './annotations'

const rect = createRect('r1', { x: 0, y: 0 }, { x: 100, y: 50 }, DEFAULT_STYLE)
const arrow = createArrow('a1', { x: 10, y: 10 }, { x: 60, y: 40 }, DEFAULT_STYLE)
const text = createText('t1', { x: 5, y: 5 }, 'Before', DEFAULT_STYLE)

const state = () => useAnnotationsStore.getState()

describe('useAnnotationsStore', () => {
  beforeEach(() => {
    useAnnotationsStore.setState({ annotations: [], selectedId: null })
  })

  it('starts empty with nothing selected', () => {
    expect(state().annotations).toEqual([])
    expect(state().selectedId).toBeNull()
  })

  it('adds annotations in drawing order', () => {
    state().add(rect)
    state().add(arrow)

    expect(state().annotations).toEqual([rect, arrow])
  })

  it('ignores adding an annotation whose id is already used', () => {
    state().add(rect)

    state().add({ ...arrow, id: 'r1' })

    expect(state().annotations).toEqual([rect])
  })

  it('selects an annotation by id, and clears the selection with null', () => {
    state().add(rect)

    state().select('r1')
    expect(state().selectedId).toBe('r1')

    state().select(null)
    expect(state().selectedId).toBeNull()
  })

  it('ignores selecting an id that does not exist', () => {
    state().add(rect)
    state().select('r1')

    state().select('missing')

    expect(state().selectedId).toBe('r1')
  })

  it('moves only the named annotation', () => {
    state().add(rect)
    state().add(arrow)

    state().move('a1', 5, -5)

    expect(state().annotations).toEqual([rect, { ...arrow, x: 15, y: 5 }])
  })

  it('moves the named annotation to an absolute origin', () => {
    state().add(rect)
    state().add(arrow)

    state().moveTo('a1', 70, 80)

    expect(state().annotations).toEqual([rect, { ...arrow, x: 70, y: 80 }])
  })

  it('transforms (resizes) only the named annotation', () => {
    state().add(rect)
    state().add(arrow)

    state().transform('r1', { x: 1, y: 2, scaleX: 2, scaleY: 2 })

    expect(state().annotations).toEqual([
      { ...rect, x: 1, y: 2, width: 200, height: 100 },
      arrow,
    ])
  })

  it('restyles only the named annotation, merging the style given', () => {
    state().add(rect)
    state().add(arrow)

    state().restyle('a1', { color: '#0000ff' })

    expect(state().annotations).toEqual([rect, { ...arrow, color: '#0000ff' }])
  })

  it('replaces the whole list, keeping the selection only if it survives', () => {
    state().add(rect)
    state().add(arrow)
    state().select('a1')

    state().replaceAll([arrow])
    expect(state()).toMatchObject({ annotations: [arrow], selectedId: 'a1' })

    state().replaceAll([rect])
    expect(state()).toMatchObject({ annotations: [rect], selectedId: null })
  })

  it('edits the text of a text annotation', () => {
    state().add(text)

    state().setText('t1', 'After')

    expect(state().annotations).toEqual([{ ...text, text: 'After' }])
  })

  it('does not set text on an annotation that is not text', () => {
    state().add(rect)

    state().setText('r1', 'nope')

    expect(state().annotations).toEqual([rect])
  })

  it('leaves the list untouched when an action names an unknown id', () => {
    state().add(rect)
    const before = state().annotations

    state().move('missing', 1, 1)
    state().transform('missing', { x: 0, y: 0, scaleX: 2, scaleY: 2 })
    state().setText('missing', 'x')
    state().remove('missing')

    expect(state().annotations).toBe(before)
  })

  it('does not notify subscribers when an action changes nothing', () => {
    state().add(rect)
    state().add(text)
    const listener = vi.fn()
    const unsubscribe = useAnnotationsStore.subscribe(listener)

    state().add(rect)
    state().select('missing')
    state().move('missing', 1, 1)
    state().transform('missing', { x: 0, y: 0, scaleX: 2, scaleY: 2 })
    state().setText('missing', 'x')
    state().remove('missing')
    state().restyle('missing', { color: '#0000ff' })
    state().moveTo('r1', rect.x, rect.y)
    state().replaceAll(state().annotations)
    state().restyle('r1', { color: rect.color, strokeWidth: rect.strokeWidth })
    state().setText('r1', 'not a text annotation')
    state().setText('t1', text.text)
    state().transform('r1', { x: 0, y: 0, scaleX: 0, scaleY: 1 })
    unsubscribe()

    expect(listener).not.toHaveBeenCalled()
  })

  it('removes an annotation, clearing the selection if it was selected', () => {
    state().add(rect)
    state().add(arrow)
    state().select('r1')

    state().remove('r1')

    expect(state().annotations).toEqual([arrow])
    expect(state().selectedId).toBeNull()
  })

  it('keeps the selection when removing a different annotation', () => {
    state().add(rect)
    state().add(arrow)
    state().select('r1')

    state().remove('a1')

    expect(state().selectedId).toBe('r1')
  })

  it('clears every annotation and the selection', () => {
    state().add(rect)
    state().add(createMarker('m1', { x: 0, y: 0 }, 1, DEFAULT_STYLE))
    state().select('m1')

    state().clear()

    expect(state().annotations).toEqual([])
    expect(state().selectedId).toBeNull()
  })

  it('notifies no subscriber when clearing with nothing to clear', () => {
    const spy = vi.fn()
    const unsubscribe = useAnnotationsStore.subscribe(spy)

    state().clear()

    unsubscribe()
    expect(spy).not.toHaveBeenCalled()
  })

  it('keeps state plain and serializable', () => {
    state().add(rect)
    state().add(arrow)
    state().add(text)
    state().select('a1')

    const { annotations, selectedId } = state()
    const data = { annotations, selectedId }

    expect(JSON.parse(JSON.stringify(data))).toEqual(data)
  })
})
