import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openImagesFromMenu, openIntoSlots } from './openImages'
import { fakeDesktopApp } from '../test/fakeDesktopApp'
import { useAppViewStore } from '../store/appView'
import { takeDrops } from './slotDrop'
import { SLOT_IDS, type SlotId } from './slots'
import { useActiveSlotStore } from '../store/activeSlot'
import { useImageSlotsStore } from '../store/imageSlots'

const image = { name: 'shot.png', dataUrl: 'data:image/png;base64,abc', width: 100, height: 50 }
const file = (name: string) => new File(['x'], name, { type: 'image/png' })

const now = (change: () => void) => change()

describe('openIntoSlots', () => {
  let taken: [SlotId, string][]
  let stops: (() => void)[]

  beforeEach(() => {
    taken = []
    useImageSlotsStore.setState({ slots: { A: null, B: null } })
    useActiveSlotStore.setState({ active: null, loading: [] })
    // What a slot's card does: it starts loading at once.
    stops = SLOT_IDS.map((slot) =>
      takeDrops(slot, (data) => {
        taken.push([slot, data.files[0].name])
        useActiveSlotStore.getState().setLoading(slot, true)
      }),
    )
  })
  afterEach(() => stops.forEach((stop) => stop()))

  it('fills the empty slots in order', () => {
    expect(openIntoSlots([file('1.png'), file('2.png')], now)).toBe(2)
    expect(taken).toEqual([['A', '1.png'], ['B', '2.png']])
  })

  it('adds slots for more, up to the most there can be, and says how many it placed', () => {
    useImageSlotsStore.setState({ slots: { A: image, B: null } })

    expect(openIntoSlots(['1', '2', '3', '4'].map(file), now)).toBe(3)

    expect(taken).toEqual([['B', '1'], ['C', '2'], ['D', '3']])
  })

  it('puts the first in the slot that was clicked, as a paste would', () => {
    useImageSlotsStore.setState({ slots: { A: image, B: image } })
    useActiveSlotStore.setState({ active: 'B' })

    expect(openIntoSlots([file('1.png'), file('2.png')], now)).toBe(2)

    expect(taken).toEqual([['B', '1.png'], ['C', '2.png']])
  })

  it('leaves a slot alone that already has an image on the way', () => {
    useActiveSlotStore.setState({ loading: ['A'] })
    openIntoSlots([file('1.png')], now)
    expect(taken).toEqual([['B', '1.png']])
  })

  it('places none when every slot is full', () => {
    useImageSlotsStore.setState({ slots: { A: image, B: image, C: image, D: image } })
    expect(openIntoSlots([file('1.png')], now)).toBe(0)
    expect(taken).toEqual([])
  })

  it('renders an added slot before handing it a file', () => {
    useImageSlotsStore.setState({ slots: { A: image, B: image } })
    stops[2]()
    const mounted = vi.fn((change: () => void) => {
      change()
      takeDrops('C', (data) => taken.push(['C', data.files[0].name]))
    })

    openIntoSlots([file('1.png')], mounted)

    expect(mounted).toHaveBeenCalledTimes(1)
    expect(taken).toEqual([['C', '1.png']])
  })
})

describe('openImagesFromMenu', () => {
  it('stays on Report when the dialog is cancelled', async () => {
    const app = fakeDesktopApp()
    useAppViewStore.setState({ view: 'report' })

    openImagesFromMenu()
    await vi.waitFor(() => expect(app.openImages).toHaveBeenCalledWith(SLOT_IDS.length))
    await Promise.resolve()

    expect(useAppViewStore.getState().view).toBe('report')
  })

  it('shows Compare once images are chosen, so its slots are there to take them', async () => {
    const app = fakeDesktopApp()
    app.openImages.mockResolvedValue({
      files: [{ name: 'shot.png', type: 'image/png', bytes: new Uint8Array([1]) }],
      leftOut: 0,
    })
    useAppViewStore.setState({ view: 'report' })

    openImagesFromMenu()

    await vi.waitFor(() => expect(useAppViewStore.getState().view).toBe('compare'))
  })
})
