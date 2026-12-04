import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useCanvasViewStore } from './canvasView'

describe('useCanvasViewStore', () => {
  beforeEach(() => {
    useCanvasViewStore.setState({ scale: 1 })
  })

  it('starts at full size', () => {
    expect(useCanvasViewStore.getState().scale).toBe(1)
  })

  it('records the display scale', () => {
    useCanvasViewStore.getState().setScale(0.4)

    expect(useCanvasViewStore.getState().scale).toBe(0.4)
  })

  it('does not notify subscribers when the scale is unchanged', () => {
    const listener = vi.fn()
    const unsubscribe = useCanvasViewStore.subscribe(listener)

    useCanvasViewStore.getState().setScale(1)
    unsubscribe()

    expect(listener).not.toHaveBeenCalled()
  })
})
