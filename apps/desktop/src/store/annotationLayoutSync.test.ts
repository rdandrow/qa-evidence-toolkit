import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRect, DEFAULT_STYLE } from '../lib/annotations'
import { trackAnnotationHistory, useAnnotationHistoryStore } from './annotationHistory'
import { syncAnnotationsWithLayout } from './annotationLayoutSync'
import { useAnnotationsStore } from './annotations'
import { useImageSlotsStore } from './imageSlots'
import { useLayoutModeStore } from './layoutMode'
import { DEFAULT_LABELS, useSlotLabelsStore } from './slotLabels'
import { useTextEditorStore } from './textEditor'

const image = (dataUrl: string, width = 100, height = 100) => ({
  name: dataUrl,
  dataUrl,
  width,
  height,
})

// With two 100x100 images in match-height: A is drawn at x 0..100, B at 104..204.
const onA = createRect('onA', { x: 10, y: 10 }, { x: 30, y: 40 }, DEFAULT_STYLE)
const onB = createRect('onB', { x: 120, y: 10 }, { x: 150, y: 40 }, DEFAULT_STYLE)

const slots = () => useImageSlotsStore.getState()
const annotations = () => useAnnotationsStore.getState().annotations

describe('syncAnnotationsWithLayout', () => {
  let stop: () => void

  beforeEach(() => {
    useImageSlotsStore.setState({ slots: { A: null, B: null } })
    useLayoutModeStore.setState({ mode: 'match-height' })
    // No labels, so no band above the images: the coordinates below start at y 0.
    useSlotLabelsStore.setState({ labels: { ...DEFAULT_LABELS, A: '', B: '' } })
    useAnnotationsStore.setState({ annotations: [], selectedId: null })
    useTextEditorStore.setState({ editing: null, draft: '' })
    stop = syncAnnotationsWithLayout()
    slots().setSlotImage('A', image('a'))
    slots().setSlotImage('B', image('b'))
    useAnnotationsStore.setState({ annotations: [onA, onB], selectedId: 'onB' })
  })

  afterEach(() => stop())

  it('moves annotations down with their images when a label band appears, and back up when it goes', () => {
    // Images 100 tall: the band is 28 tall.
    useSlotLabelsStore.getState().setLabel('A', 'Expected')
    expect(annotations()).toEqual([
      { ...onA, y: onA.y + 28 },
      { ...onB, y: onB.y + 28 },
    ])

    useSlotLabelsStore.getState().setLabel('A', '')
    expect(annotations()).toEqual([onA, onB])
  })

  it('leaves annotations alone while a label is only being retyped', () => {
    useSlotLabelsStore.getState().setLabel('A', 'E')
    const placed = annotations()
    const listener = vi.fn()
    const unsubscribe = useAnnotationsStore.subscribe(listener)

    useSlotLabelsStore.getState().setLabel('A', 'Ex')
    useSlotLabelsStore.getState().setLabel('B', 'Actual')
    unsubscribe()

    expect(annotations()).toBe(placed)
    expect(listener).not.toHaveBeenCalled()
  })

  it('does not make a label change an undo step', () => {
    const stopHistory = trackAnnotationHistory()
    useAnnotationHistoryStore.setState({ past: [], future: [] })

    useSlotLabelsStore.getState().setLabel('A', 'Expected')
    stopHistory()

    expect(useAnnotationHistoryStore.getState().past).toEqual([])
  })

  it('keeps the annotations on the image that wasn’t replaced', () => {
    slots().setSlotImage('B', image('b-recaptured'))

    expect(annotations()).toEqual([onA])
    expect(useAnnotationsStore.getState().selectedId).toBeNull()
  })

  it('drops the annotations of a cleared image, and keeps the rest through the next one', () => {
    slots().clearSlot('B')
    expect(annotations()).toEqual([onA])

    // In match-height the shorter image sets the height, so a larger B is scaled down to
    // 100x100 and A is drawn where it was: its annotation stays put.
    slots().setSlotImage('B', image('b-new', 200, 200))
    expect(annotations()).toEqual([onA])
  })

  it('keeps every annotation on its image when a slot is added, filled, and removed', () => {
    useSlotLabelsStore.getState().setLabel('C', '')
    slots().addSlot()
    expect(annotations()).toEqual([onA, onB])

    // A shorter third image makes match-height draw the others at half size: B at 54..104.
    slots().setSlotImage('C', image('c', 100, 50))
    const half = { strokeWidth: DEFAULT_STYLE.strokeWidth / 2 }
    expect(annotations()).toEqual([
      { ...onA, ...half, x: 5, y: 5, width: 10, height: 15 },
      { ...onB, ...half, x: 62, y: 5, width: 15, height: 15 },
    ])

    const onC = createRect('onC', { x: 120, y: 5 }, { x: 140, y: 20 }, DEFAULT_STYLE)
    useAnnotationsStore.getState().add(onC)
    slots().removeSlot('C')
    expect(annotations()).toEqual([onA, onB])
  })

  it('moves annotations with their image when the layout resizes it', () => {
    // A shorter B (50 tall) makes match-height draw A at half size.
    slots().setSlotImage('B', image('b-short', 100, 50))

    expect(annotations()).toEqual([
      { ...onA, x: 5, y: 5, width: 10, height: 15, strokeWidth: DEFAULT_STYLE.strokeWidth / 2 },
    ])
  })

  it('moves annotations with their image when the normalization mode changes', () => {
    // A wide B (200x100) is drawn at x 104..304 in match-height.
    slots().setSlotImage('B', image('wide', 200, 100))
    const onWide = createRect('w', { x: 124, y: 10 }, { x: 164, y: 50 }, DEFAULT_STYLE)
    useAnnotationsStore.setState({ annotations: [onA, onWide] })

    // match-width scales B to 100x50, centered: drawn at (104, 25), half size. A is unchanged.
    useLayoutModeStore.getState().setMode('match-width')

    expect(annotations()).toEqual([
      onA,
      { ...onWide, x: 114, y: 30, width: 20, height: 20, strokeWidth: DEFAULT_STYLE.strokeWidth / 2 },
    ])
  })

  it('drops everything once both images have been replaced', () => {
    slots().clearSlot('A')
    slots().clearSlot('B')
    slots().setSlotImage('A', image('new-a'))
    slots().setSlotImage('B', image('new-b'))

    expect(annotations()).toEqual([])
  })

  it('stops syncing when stopped', () => {
    stop()
    slots().setSlotImage('B', image('b-recaptured'))

    expect(annotations()).toEqual([onA, onB])
  })

  describe('with undo history', () => {
    let stopHistory: () => void
    const history = () => useAnnotationHistoryStore.getState()

    beforeEach(() => {
      useAnnotationHistoryStore.setState({ past: [], future: [] })
      stopHistory = trackAnnotationHistory()
    })

    afterEach(() => stopHistory())

    it('re-places saved steps on the new layout, and records no step for the change', () => {
      useAnnotationsStore.getState().remove('onB')
      useAnnotationsStore.getState().moveTo('onA', 50, 50)
      history().undo()

      // A shorter B (50 tall) makes match-height draw A at half size.
      slots().setSlotImage('B', image('b-short', 100, 50))
      // Removing onB was the only step left to undo, and onB went with its image, so that
      // step would change nothing: it's gone, and the change itself isn't a step.
      expect(history().past).toEqual([])

      const half = { strokeWidth: DEFAULT_STYLE.strokeWidth / 2, width: 10, height: 15 }
      expect(annotations()).toEqual([{ ...onA, ...half, x: 5, y: 5 }])
      history().redo()
      expect(annotations()).toEqual([{ ...onA, ...half, x: 25, y: 25 }])
      history().undo()
      expect(annotations()).toEqual([{ ...onA, ...half, x: 5, y: 5 }])
    })
  })

  describe('with text being typed (no blur ends it, e.g. a file dropped on a slot)', () => {
    function typeNewText() {
      useTextEditorStore.getState().startNew({ x: 10, y: 10 })
      useTextEditorStore.getState().setDraft('Hi')
    }

    it('commits it first, so it follows its image like the rest', () => {
      typeNewText()

      slots().setSlotImage('B', image('b-short', 100, 50))

      expect(useTextEditorStore.getState().editing).toBeNull()
      expect(annotations().at(-1)).toMatchObject({ kind: 'text', text: 'Hi', x: 5, y: 5 })
    })

    it('commits it when another image is cleared, and keeps it like the rest', () => {
      typeNewText()

      slots().clearSlot('B')

      expect(useTextEditorStore.getState().editing).toBeNull()
      expect(annotations().at(-1)).toMatchObject({ kind: 'text', text: 'Hi', x: 10, y: 10 })
    })
  })
})
