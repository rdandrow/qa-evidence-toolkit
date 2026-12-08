import { describe, expect, it, beforeEach, vi } from 'vitest'
import { useLayoutModeStore } from './layoutMode'

describe('useLayoutModeStore', () => {
  beforeEach(() => {
    useLayoutModeStore.setState({ mode: 'match-height' })
  })

  it('defaults to match-height', () => {
    expect(useLayoutModeStore.getState().mode).toBe('match-height')
  })

  it('switches to another normalization mode', () => {
    useLayoutModeStore.getState().setMode('fit')

    expect(useLayoutModeStore.getState().mode).toBe('fit')
  })

  it('does not notify subscribers when the mode is unchanged', () => {
    const listener = vi.fn()
    const unsubscribe = useLayoutModeStore.subscribe(listener)

    useLayoutModeStore.getState().setMode('match-height')
    unsubscribe()

    expect(listener).not.toHaveBeenCalled()
  })
})
