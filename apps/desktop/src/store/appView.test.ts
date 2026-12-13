import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppViewStore } from './appView'

describe('useAppViewStore', () => {
  beforeEach(() => {
    useAppViewStore.setState({ view: 'compare' })
  })

  it('opens on Compare', () => {
    expect(useAppViewStore.getState().view).toBe('compare')
  })

  it('switches to Report and back', () => {
    useAppViewStore.getState().setView('report')
    expect(useAppViewStore.getState().view).toBe('report')

    useAppViewStore.getState().setView('compare')
    expect(useAppViewStore.getState().view).toBe('compare')
  })

  it('tells no one when the view is already showing', () => {
    const listener = vi.fn()
    const stop = useAppViewStore.subscribe(listener)

    useAppViewStore.getState().setView('compare')
    stop()

    expect(listener).not.toHaveBeenCalled()
  })
})
