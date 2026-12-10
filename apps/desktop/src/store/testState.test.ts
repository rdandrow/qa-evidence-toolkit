import { beforeEach, describe, expect, it } from 'vitest'
import { createRect, DEFAULT_STYLE } from '../lib/annotations'
import { computeLayout } from '../lib/layout'
import { useActiveSlotStore } from './activeSlot'
import { useAnnotationHistoryStore } from './annotationHistory'
import { useAnnotationToolStore } from './annotationTool'
import { useAnnotationsStore } from './annotations'
import { useCanvasViewStore } from './canvasView'
import { useImageSlotsStore } from './imageSlots'
import { useLayoutModeStore } from './layoutMode'
import { DEFAULT_LABELS, useSlotLabelsStore } from './slotLabels'
import { readTestState } from './testState'
import { useTextEditorStore } from './textEditor'

const expected = { name: 'expected.png', dataUrl: 'data:image/png;base64,aaa', width: 900, height: 560 }
const actual = { name: 'actual.png', dataUrl: 'data:image/png;base64,bbb', width: 450, height: 560 }
const rect = createRect('r1', { x: 10, y: 20 }, { x: 110, y: 80 }, DEFAULT_STYLE)

describe('readTestState', () => {
  beforeEach(() => {
    useImageSlotsStore.setState({ slots: { A: null, B: null } })
    useActiveSlotStore.setState({ active: null, loading: [] })
    useLayoutModeStore.setState({ mode: 'match-height' })
    useSlotLabelsStore.setState({ labels: DEFAULT_LABELS })
    useCanvasViewStore.setState({ scale: 1 })
    useAnnotationsStore.setState({ annotations: [], selectedId: null })
    useAnnotationToolStore.setState({ tool: 'select', style: DEFAULT_STYLE })
    useAnnotationHistoryStore.setState({ past: [], future: [] })
    useTextEditorStore.setState({ editing: null, draft: '' })
  })

  it('describes an empty app', () => {
    expect(readTestState()).toEqual({
      slots: { A: null, B: null },
      labels: { A: 'Expected', B: 'Actual' },
      activeSlot: null,
      loadingSlots: [],
      mode: 'match-height',
      layout: null,
      scale: 1,
      annotations: [],
      selectedId: null,
      tool: 'select',
      style: DEFAULT_STYLE,
      textDraft: null,
      undoSteps: 0,
      redoSteps: 0,
    })
  })

  it('reports each slot by name and size, without the image data', () => {
    useImageSlotsStore.setState({ slots: { A: expected, B: null } })

    expect(readTestState().slots).toEqual({ A: { name: 'expected.png', width: 900, height: 560 }, B: null })
  })

  it('reports the layout the canvas is drawn with, once an image is in', () => {
    useImageSlotsStore.setState({ slots: { A: expected, B: actual } })
    useLayoutModeStore.setState({ mode: 'fit' })

    expect(readTestState().layout).toEqual(
      computeLayout([expected, actual], 'fit', { labels: ['Expected', 'Actual'] }),
    )
    expect(readTestState().layout?.labels).not.toBeNull()
  })

  it('reports an added slot with its label, and lays out a panel for each missing image', () => {
    useImageSlotsStore.setState({ slots: { A: expected, B: null, C: null } })

    const state = readTestState()

    expect(state.slots).toEqual({ A: { name: 'expected.png', width: 900, height: 560 }, B: null, C: null })
    expect(state.labels).toEqual({ A: 'Expected', B: 'Actual', C: 'Image 3' })
    expect(state.layout?.images.map((image) => image !== null)).toEqual([true, false, false])
    expect(state.layout?.cells).toHaveLength(3)
  })

  it('reports the labels, and a layout with no band once they are all blank', () => {
    useImageSlotsStore.setState({ slots: { A: expected, B: actual } })
    useSlotLabelsStore.setState({ labels: { ...DEFAULT_LABELS, A: '', B: ' ' } })

    expect(readTestState().labels).toEqual({ A: '', B: ' ' })
    expect(readTestState().layout?.labels).toBeNull()
  })

  it('reports annotations, the selection, the tool, the scale and the active slot', () => {
    useAnnotationsStore.setState({ annotations: [rect], selectedId: 'r1' })
    useAnnotationToolStore.setState({ tool: 'arrow', style: { color: '#0000ff', strokeWidth: 8 } })
    useCanvasViewStore.setState({ scale: 0.5 })
    useActiveSlotStore.setState({ active: 'B', loading: ['A'] })

    expect(readTestState()).toMatchObject({
      loadingSlots: ['A'],
      annotations: [rect],
      selectedId: 'r1',
      tool: 'arrow',
      style: { color: '#0000ff', strokeWidth: 8 },
      scale: 0.5,
      activeSlot: 'B',
    })
  })

  it('reports the text being typed while the editor is open, and null when it is closed', () => {
    useTextEditorStore.setState({ editing: { id: null, at: { x: 5, y: 5 } }, draft: 'Hi' })
    expect(readTestState().textDraft).toBe('Hi')

    useTextEditorStore.setState({ editing: null, draft: '' })
    expect(readTestState().textDraft).toBeNull()
  })

  it('counts the steps that can be undone and redone', () => {
    useAnnotationHistoryStore.setState({ past: [[], [rect]], future: [[]] })

    expect(readTestState()).toMatchObject({ undoSteps: 2, redoSteps: 1 })
  })

  it('is plain data that survives being sent to a test', () => {
    useImageSlotsStore.setState({ slots: { A: expected, B: actual } })
    useAnnotationsStore.setState({ annotations: [rect], selectedId: 'r1' })

    const state = readTestState()

    expect(JSON.parse(JSON.stringify(state))).toEqual(state)
  })
})
