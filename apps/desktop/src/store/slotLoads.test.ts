import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useActiveSlotStore } from './activeSlot'
import { useImageSlotsStore } from './imageSlots'
import {
  abandonSlotLoad,
  COULD_NOT_LOAD,
  forgetSlot,
  loadIntoSlot,
  NOT_AN_IMAGE,
  refuseForSlot,
  useSlotErrorsStore,
} from './slotLoads'

const loadImageFile = vi.hoisted(() => vi.fn())
vi.mock('../lib/image', () => ({ loadImageFile }))

const image = { name: 'shot.png', dataUrl: 'data:image/png;base64,abc', width: 100, height: 50 }
const png = (name = 'shot.png') => new File(['x'], name, { type: 'image/png' })

/** A load the test finishes when it wants. */
function heldLoad() {
  let finish!: (value: typeof image) => void
  let fail!: (error: Error) => void
  loadImageFile.mockImplementationOnce(
    () =>
      new Promise((resolve, reject) => {
        finish = resolve
        fail = reject
      }),
  )
  return { finish: (value = image) => finish(value), fail: () => fail(new Error('decode')) }
}

describe('slot loads', () => {
  beforeEach(() => {
    loadImageFile.mockReset()
    useImageSlotsStore.setState({ slots: { A: null, B: null } })
    useActiveSlotStore.setState({ active: null, loading: [] })
    useSlotErrorsStore.setState({ errors: {} })
  })

  it('puts a loaded image in its slot, and frees the slot as the paste target', async () => {
    useActiveSlotStore.setState({ active: 'A' })
    loadImageFile.mockResolvedValueOnce(image)

    await loadIntoSlot('A', png())

    expect(useImageSlotsStore.getState().slots.A).toEqual(image)
    expect(useActiveSlotStore.getState()).toMatchObject({ active: null, loading: [] })
  })

  it('refuses a file that is not an image, without loading it', async () => {
    await loadIntoSlot('A', new File(['x'], 'notes.txt', { type: 'text/plain' }))

    expect(loadImageFile).not.toHaveBeenCalled()
    expect(useSlotErrorsStore.getState().errors).toEqual({ A: NOT_AN_IMAGE })
  })

  it('says so when a file cannot be decoded, and keeps the slot the paste target', async () => {
    useActiveSlotStore.setState({ active: 'A' })
    const load = heldLoad()
    const done = loadIntoSlot('A', png())
    expect(useActiveSlotStore.getState().loading).toEqual(['A'])

    load.fail()
    await done

    expect(useSlotErrorsStore.getState().errors).toEqual({ A: COULD_NOT_LOAD })
    expect(useActiveSlotStore.getState()).toMatchObject({ active: 'A', loading: [] })
  })

  it('ignores a load that finishes after a newer one started', async () => {
    const first = heldLoad()
    const second = heldLoad()
    const firstDone = loadIntoSlot('A', png('first.png'))
    const secondDone = loadIntoSlot('A', png('second.png'))

    second.finish({ ...image, name: 'second.png' })
    await secondDone
    first.finish({ ...image, name: 'first.png' })
    await firstDone

    expect(useImageSlotsStore.getState().slots.A?.name).toBe('second.png')
  })

  it('drops a load on the way when it is abandoned (a clear)', async () => {
    const load = heldLoad()
    const done = loadIntoSlot('A', png())

    abandonSlotLoad('A')
    expect(useActiveSlotStore.getState().loading).toEqual([])
    load.finish()
    await done

    expect(useImageSlotsStore.getState().slots.A).toBeNull()
  })

  it('refuses for a slot, dropping a load on the way', async () => {
    const load = heldLoad()
    const done = loadIntoSlot('A', png())

    refuseForSlot('A', NOT_AN_IMAGE)
    load.finish()
    await done

    expect(useImageSlotsStore.getState().slots.A).toBeNull()
    expect(useSlotErrorsStore.getState().errors).toEqual({ A: NOT_AN_IMAGE })
  })

  it('forgets a removed slot: its load, its error, and its turn as the paste target', async () => {
    useActiveSlotStore.setState({ active: 'A' })
    useSlotErrorsStore.getState().setError('A', NOT_AN_IMAGE)
    const load = heldLoad()
    const done = loadIntoSlot('A', png())

    forgetSlot('A')
    load.finish()
    await done

    expect(useImageSlotsStore.getState().slots.A).toBeNull()
    expect(useSlotErrorsStore.getState().errors).toEqual({})
    expect(useActiveSlotStore.getState()).toMatchObject({ active: null, loading: [] })
  })

  it('forgets the error of a removed slot that had no load on the way', () => {
    useSlotErrorsStore.getState().setError('A', NOT_AN_IMAGE)

    forgetSlot('A')

    expect(useSlotErrorsStore.getState().errors).toEqual({})
  })

  it('tells no one when an error is set to what it already is', () => {
    const { setError } = useSlotErrorsStore.getState()
    setError('A', NOT_AN_IMAGE)
    const listener = vi.fn()
    const stop = useSlotErrorsStore.subscribe(listener)

    setError('A', NOT_AN_IMAGE)
    setError('B', null)
    stop()

    expect(listener).not.toHaveBeenCalled()
  })
})
