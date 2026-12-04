import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createArrow,
  createRect,
  createText,
  DEFAULT_STYLE,
  type Annotation,
} from '../lib/annotations'
import { HISTORY_LIMIT } from '../lib/history'
import { trackAnnotationHistory, useAnnotationHistoryStore } from './annotationHistory'
import { useAnnotationsStore } from './annotations'

const rect = createRect('r1', { x: 0, y: 0 }, { x: 100, y: 50 }, DEFAULT_STYLE)
const arrow = createArrow('a1', { x: 10, y: 10 }, { x: 60, y: 40 }, DEFAULT_STYLE)
const text = createText('t1', { x: 5, y: 5 }, 'Before', DEFAULT_STYLE)

const annotations = () => useAnnotationsStore.getState()
const history = () => useAnnotationHistoryStore.getState()

/** Runs `action`, then checks that undo reverses it and redo applies it again. */
function expectUndoable(action: () => void) {
  const before = annotations().annotations
  action()
  const after = annotations().annotations
  expect(after).not.toEqual(before)

  history().undo()
  expect(annotations().annotations).toEqual(before)

  history().redo()
  expect(annotations().annotations).toEqual(after)
}

describe('annotation history', () => {
  let stop: () => void

  beforeEach(() => {
    useAnnotationsStore.setState({ annotations: [], selectedId: null })
    useAnnotationHistoryStore.setState({ past: [], future: [] })
    stop = trackAnnotationHistory()
  })

  afterEach(() => stop())

  it('starts with nothing to undo or redo', () => {
    expect(history().past).toEqual([])
    expect(history().future).toEqual([])
  })

  describe('undoes and redoes every annotation action', () => {
    beforeEach(() => {
      useAnnotationsStore.setState({ annotations: [rect, text], selectedId: null })
    })

    it('add', () => expectUndoable(() => annotations().add(arrow)))
    it('move', () => expectUndoable(() => annotations().move('r1', 5, 5)))
    it('moveTo', () => expectUndoable(() => annotations().moveTo('r1', 40, 30)))
    it('transform', () =>
      expectUndoable(() => annotations().transform('r1', { x: 0, y: 0, scaleX: 2, scaleY: 1 })))
    it('setText', () => expectUndoable(() => annotations().setText('t1', 'After')))
    it('restyle', () => expectUndoable(() => annotations().restyle('r1', { color: '#0000ff' })))
    it('remove', () => expectUndoable(() => annotations().remove('r1')))
    it('clear', () => expectUndoable(() => annotations().clear()))
    it('replaceAll', () => expectUndoable(() => annotations().replaceAll([arrow])))
  })

  it('undoes several steps in order, and redoes them', () => {
    annotations().add(rect)
    annotations().add(arrow)
    annotations().remove('r1')

    history().undo()
    expect(annotations().annotations).toEqual([rect, arrow])
    history().undo()
    expect(annotations().annotations).toEqual([rect])
    history().undo()
    expect(annotations().annotations).toEqual([])

    history().redo()
    history().redo()
    history().redo()
    expect(annotations().annotations).toEqual([arrow])
  })

  it('does nothing with nothing to undo or redo', () => {
    annotations().add(rect)
    const spy = vi.fn()
    const unsubscribe = useAnnotationsStore.subscribe(spy)

    history().redo()
    history().undo()
    history().undo()

    unsubscribe()
    expect(spy).toHaveBeenCalledTimes(1)
    expect(annotations().annotations).toEqual([])
  })

  it('discards what could be redone once a new change is made', () => {
    annotations().add(rect)
    history().undo()

    annotations().add(arrow)

    expect(history().future).toEqual([])
    history().redo()
    expect(annotations().annotations).toEqual([arrow])
  })

  it('records no step for selection, or for actions that change nothing', () => {
    annotations().add(rect)

    annotations().select('r1')
    annotations().select(null)
    annotations().moveTo('r1', rect.x, rect.y)
    annotations().remove('missing')
    annotations().restyle('r1', { color: rect.color })
    annotations().replaceAll(annotations().annotations)

    expect(history().past).toHaveLength(1)
  })

  it('records no step for clearing annotations that are already empty', () => {
    annotations().clear()

    expect(history().past).toEqual([])
  })

  it('keeps the selection through undo when its annotation is still there', () => {
    annotations().add(rect)
    annotations().add(arrow)
    annotations().select('r1')

    history().undo()
    expect(annotations().selectedId).toBe('r1')

    annotations().select(null)
    history().redo()
    annotations().select('a1')
    history().undo()
    expect(annotations().selectedId).toBeNull()
  })

  it(`keeps the last ${HISTORY_LIMIT} steps`, () => {
    annotations().add(rect)
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) annotations().moveTo('r1', i + 1, 0)

    expect(history().past).toHaveLength(HISTORY_LIMIT)
  })

  describe('rebase', () => {
    const shift = (list: Annotation[]) => list.map((a) => ({ ...a, x: a.x + 1000 }))

    it('re-places the current annotations and every saved step, without recording a step', () => {
      annotations().add(rect)
      annotations().add(arrow)
      history().undo()

      history().rebase(shift)

      expect(annotations().annotations).toEqual(shift([rect]))
      expect(history().past).toEqual([[]])
      expect(history().future).toEqual([shift([rect, arrow])])

      history().redo()
      expect(annotations().annotations).toEqual(shift([rect, arrow]))
    })

    it('changes nothing when the update keeps every step', () => {
      annotations().add(rect)
      const spy = vi.fn()
      const historySpy = vi.fn()
      const unsubscribe = useAnnotationsStore.subscribe(spy)
      const unsubscribeHistory = useAnnotationHistoryStore.subscribe(historySpy)

      history().rebase((list) => list)

      unsubscribe()
      unsubscribeHistory()
      expect(spy).not.toHaveBeenCalled()
      expect(historySpy).not.toHaveBeenCalled()
    })

    it('drops steps that no longer change anything, so every undo does something', () => {
      // Drawn on an image that's then replaced: those steps differ only by what it drops.
      annotations().add(rect)
      annotations().add(arrow)
      annotations().moveTo('a1', 0, 0)
      annotations().add(text)
      history().undo()
      const dropArrow = (list: Annotation[]) => list.filter((a) => a.id !== 'a1')

      history().rebase(dropArrow)

      expect(annotations().annotations).toEqual([rect])
      expect(history().past).toEqual([[]])
      expect(history().future).toEqual([[rect, text]])
    })
  })

  it('stops recording once tracking stops', () => {
    stop()

    annotations().add(rect)

    expect(history().past).toEqual([])
    stop = () => {}
  })
})
