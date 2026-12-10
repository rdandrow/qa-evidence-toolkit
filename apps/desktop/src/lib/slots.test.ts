import { describe, expect, it } from 'vitest'
import { emptySlotAt, everyImageDecoded, isRemovable, layoutSlots, loadedSlots, slotIds } from './slots'

const image = { name: 'shot.png', dataUrl: 'data:image/png;base64,abc', width: 100, height: 100 }

describe('slotIds', () => {
  it('lists the slots on the page in their fixed order, empty ones included', () => {
    expect(slotIds({ D: null, B: image, A: null })).toEqual(['A', 'B', 'D'])
  })
})

describe('loadedSlots', () => {
  it('keeps only the slots that hold an image', () => {
    expect(loadedSlots({ A: image, B: null, C: image })).toEqual({ A: image, C: image })
  })
})

describe('isRemovable', () => {
  it('is true for the added slots only', () => {
    expect((['A', 'B', 'C', 'D'] as const).filter(isRemovable)).toEqual(['C', 'D'])
  })
})

describe('layoutSlots', () => {
  it('is null while no slot holds an image', () => {
    expect(layoutSlots({ A: null, B: null }, 'fit')).toBeNull()
  })

  it('lays out every slot on the page with its own label', () => {
    const laidOut = layoutSlots({ A: null, B: image, D: null }, 'fit', { A: 'Figma', B: 'Phone', C: 'not shown', D: 'Web' })

    expect(laidOut?.ids).toEqual(['A', 'B', 'D'])
    expect(laidOut?.layout.images.map((rect) => rect !== null)).toEqual([false, true, false])
    expect(laidOut?.layout.labels?.areas.map((area) => area.text)).toEqual(['Figma', 'Phone', 'Web'])
  })
})

describe('everyImageDecoded', () => {
  const element = {} as HTMLImageElement
  const none = { A: null, B: null, C: null, D: null }

  it('waits for the images there are, and not for empty slots', () => {
    const slots = { A: image, B: null, C: image }

    expect(everyImageDecoded(slots, { ...none, A: element })).toBe(false)
    expect(everyImageDecoded(slots, { ...none, A: element, C: element })).toBe(true)
  })

  it('is false while there is no image at all', () => {
    expect(everyImageDecoded({ A: null, B: null }, none)).toBe(false)
  })
})

describe('emptySlotAt', () => {
  // A at 0..100, B's panel at 104..204, C at 208..308, all 100 tall.
  const laidOut = layoutSlots({ A: image, B: null, C: image }, 'match-height')!

  it('is the slot whose empty panel holds the point', () => {
    expect(emptySlotAt(laidOut, { x: 150, y: 50 })).toBe('B')
  })

  it.each([
    ['an image', { x: 50, y: 50 }],
    ['the gap', { x: 102, y: 50 }],
    ['below the canvas', { x: 150, y: 101 }],
  ])('is null over %s', (_, point) => {
    expect(emptySlotAt(laidOut, point)).toBeNull()
  })
})
