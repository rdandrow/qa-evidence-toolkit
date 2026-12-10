import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_LABELS, LABEL_MAX_LENGTH, useSlotLabelsStore } from './slotLabels'

const labels = () => useSlotLabelsStore.getState().labels

describe('useSlotLabelsStore', () => {
  beforeEach(() => {
    useSlotLabelsStore.setState({ labels: { ...DEFAULT_LABELS } })
  })

  it('starts with Expected and Actual, then numbers the images added after them', () => {
    expect(labels()).toEqual({ A: 'Expected', B: 'Actual', C: 'Image 3', D: 'Image 4' })
  })

  it('renames one slot without touching the other', () => {
    useSlotLabelsStore.getState().setLabel('B', 'Build 1.3')

    expect(labels()).toEqual({ ...DEFAULT_LABELS, B: 'Build 1.3' })
  })

  it('keeps the text as typed, spaces included, and allows an empty label', () => {
    useSlotLabelsStore.getState().setLabel('A', 'Build 1.2 ')
    expect(labels().A).toBe('Build 1.2 ')

    useSlotLabelsStore.getState().setLabel('A', '')
    expect(labels().A).toBe('')
  })

  it('cuts a label that is too long to fit above an image', () => {
    useSlotLabelsStore.getState().setLabel('A', 'x'.repeat(LABEL_MAX_LENGTH + 10))

    expect(labels().A).toHaveLength(LABEL_MAX_LENGTH)
  })

  it('never cuts a character in half', () => {
    useSlotLabelsStore.getState().setLabel('A', 'x'.repeat(LABEL_MAX_LENGTH - 1) + '😀')

    expect(labels().A).toBe('x'.repeat(LABEL_MAX_LENGTH - 1))
  })

  it('does not notify subscribers when the label is unchanged', () => {
    const listener = vi.fn()
    const unsubscribe = useSlotLabelsStore.subscribe(listener)

    useSlotLabelsStore.getState().setLabel('A', 'Expected')
    unsubscribe()

    expect(listener).not.toHaveBeenCalled()
  })

  it('is plain data', () => {
    expect(JSON.parse(JSON.stringify(labels()))).toEqual(labels())
  })
})
