import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useActiveSlotStore } from './activeSlot'

describe('useActiveSlotStore', () => {
  beforeEach(() => {
    useActiveSlotStore.setState({ active: null, loading: [] })
  })

  it('starts with no active slot', () => {
    expect(useActiveSlotStore.getState().active).toBeNull()
  })

  it('makes a slot active, and no slot active again', () => {
    useActiveSlotStore.getState().setActive('B')
    expect(useActiveSlotStore.getState().active).toBe('B')

    useActiveSlotStore.getState().setActive(null)
    expect(useActiveSlotStore.getState().active).toBeNull()
  })

  it('does not notify subscribers when the active slot is unchanged', () => {
    useActiveSlotStore.getState().setActive('A')
    const listener = vi.fn()
    const unsubscribe = useActiveSlotStore.subscribe(listener)

    useActiveSlotStore.getState().setActive('A')
    unsubscribe()

    expect(listener).not.toHaveBeenCalled()
  })

  it('tracks which slots are loading an image', () => {
    useActiveSlotStore.getState().setLoading('A', true)
    useActiveSlotStore.getState().setLoading('B', true)
    expect(useActiveSlotStore.getState().loading).toEqual(['A', 'B'])

    useActiveSlotStore.getState().setLoading('A', false)
    expect(useActiveSlotStore.getState().loading).toEqual(['B'])
  })

  it('does not notify subscribers when a slot is already marked that way', () => {
    useActiveSlotStore.getState().setLoading('A', true)
    const listener = vi.fn()
    const unsubscribe = useActiveSlotStore.subscribe(listener)

    useActiveSlotStore.getState().setLoading('A', true)
    useActiveSlotStore.getState().setLoading('B', false)
    unsubscribe()

    expect(listener).not.toHaveBeenCalled()
  })
})
