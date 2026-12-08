import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useActiveSlotStore } from './activeSlot'

describe('useActiveSlotStore', () => {
  beforeEach(() => {
    useActiveSlotStore.setState({ active: null })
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
})
