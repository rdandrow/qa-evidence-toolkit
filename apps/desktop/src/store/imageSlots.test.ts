import { describe, expect, it, beforeEach, vi } from 'vitest'
import { slotIds } from '../lib/slots'
import { useImageSlotsStore } from './imageSlots'

const sampleImage = {
  name: 'shot.png',
  dataUrl: 'data:image/png;base64,abc',
  width: 100,
  height: 50,
}

describe('useImageSlotsStore', () => {
  beforeEach(() => {
    useImageSlotsStore.setState({ slots: { A: null, B: null } })
  })

  it('starts with both slots empty', () => {
    expect(useImageSlotsStore.getState().slots).toEqual({ A: null, B: null })
  })

  it('sets the image for a given slot without touching the other slot', () => {
    useImageSlotsStore.getState().setSlotImage('A', sampleImage)

    const { slots } = useImageSlotsStore.getState()
    expect(slots.A).toEqual(sampleImage)
    expect(slots.B).toBeNull()
  })

  it('replaces an existing image in a slot', () => {
    useImageSlotsStore.getState().setSlotImage('A', sampleImage)
    const replacement = { ...sampleImage, name: 'other.png' }

    useImageSlotsStore.getState().setSlotImage('A', replacement)

    expect(useImageSlotsStore.getState().slots.A).toEqual(replacement)
  })

  it('clears a slot', () => {
    useImageSlotsStore.getState().setSlotImage('B', sampleImage)

    useImageSlotsStore.getState().clearSlot('B')

    expect(useImageSlotsStore.getState().slots.B).toBeNull()
  })

  it('adds an empty slot at a time, up to four', () => {
    const { addSlot } = useImageSlotsStore.getState()

    addSlot()
    expect(useImageSlotsStore.getState().slots).toEqual({ A: null, B: null, C: null })
    addSlot()
    expect(useImageSlotsStore.getState().slots).toEqual({ A: null, B: null, C: null, D: null })

    const listener = vi.fn()
    const unsubscribe = useImageSlotsStore.subscribe(listener)
    addSlot()
    unsubscribe()
    expect(listener).not.toHaveBeenCalled()
  })

  it('removes an added slot with its image, and gives its place to the next one added', () => {
    const { addSlot, removeSlot, setSlotImage } = useImageSlotsStore.getState()
    addSlot()
    addSlot()
    setSlotImage('C', sampleImage)

    removeSlot('C')
    expect(useImageSlotsStore.getState().slots).toEqual({ A: null, B: null, D: null })

    addSlot()
    expect(slotIds(useImageSlotsStore.getState().slots)).toEqual(['A', 'B', 'C', 'D'])
    expect(useImageSlotsStore.getState().slots.C).toBeNull()
  })

  it.each([
    ['removing one of the first two slots', () => useImageSlotsStore.getState().removeSlot('B')],
    ['removing a slot that is not there', () => useImageSlotsStore.getState().removeSlot('C')],
    ['an image for a slot that is not there', () => useImageSlotsStore.getState().setSlotImage('C', sampleImage)],
    ['clearing a slot that is not there', () => useImageSlotsStore.getState().clearSlot('D')],
  ])('ignores %s', (_, act) => {
    const listener = vi.fn()
    const unsubscribe = useImageSlotsStore.subscribe(listener)

    act()
    unsubscribe()

    expect(listener).not.toHaveBeenCalled()
  })

  it('does not notify subscribers when clearing a slot that is already empty', () => {
    const listener = vi.fn()
    const unsubscribe = useImageSlotsStore.subscribe(listener)

    useImageSlotsStore.getState().clearSlot('A')
    unsubscribe()

    expect(listener).not.toHaveBeenCalled()
  })

  it('does not notify subscribers when a slot is set to the image it already holds', () => {
    useImageSlotsStore.getState().setSlotImage('A', sampleImage)
    const listener = vi.fn()
    const unsubscribe = useImageSlotsStore.subscribe(listener)

    // Loading the same file again gives an equal image, never the same object.
    useImageSlotsStore.getState().setSlotImage('A', { ...sampleImage })
    unsubscribe()

    expect(listener).not.toHaveBeenCalled()
  })
})
