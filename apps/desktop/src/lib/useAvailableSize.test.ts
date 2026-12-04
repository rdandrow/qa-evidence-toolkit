import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useAvailableSize } from './useAvailableSize'

// jsdom has no ResizeObserver; this stand-in lets a test trigger a resize.
class FakeResizeObserver {
  static instances: FakeResizeObserver[] = []
  observed: Element[] = []
  callback: () => void
  constructor(callback: () => void) {
    this.callback = callback
    FakeResizeObserver.instances.push(this)
  }
  observe(element: Element) {
    this.observed.push(element)
  }
  disconnect = vi.fn()
  /** Like the real one, it only reports elements it was asked to observe. */
  fire() {
    if (this.observed.length > 0) this.callback()
  }
}

function element(width: number) {
  const el = document.createElement('div')
  el.getBoundingClientRect = () => ({ width }) as DOMRect
  return el
}

describe('useAvailableSize', () => {
  beforeEach(() => {
    FakeResizeObserver.instances = []
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    vi.stubGlobal('innerHeight', 900)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reports zero width until an element is attached', () => {
    const { result } = renderHook(() => useAvailableSize())

    expect(result.current[1]).toEqual({ width: 0, height: 900 })
  })

  it('measures the attached element, and re-measures when it resizes', () => {
    const el = element(1200)
    const { result } = renderHook(() => useAvailableSize())

    act(() => result.current[0](el))
    expect(result.current[1]).toEqual({ width: 1200, height: 900 })

    el.getBoundingClientRect = () => ({ width: 800 }) as DOMRect
    act(() => FakeResizeObserver.instances.at(-1)!.fire())
    expect(result.current[1].width).toBe(800)
  })

  it('tracks the window height', () => {
    const { result } = renderHook(() => useAvailableSize())

    vi.stubGlobal('innerHeight', 500)
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })

    expect(result.current[1].height).toBe(500)
  })

  it('stops observing when the element is detached or the hook unmounts', () => {
    const { result, unmount } = renderHook(() => useAvailableSize())

    act(() => result.current[0](element(1200)))
    const observer = FakeResizeObserver.instances.at(-1)!
    act(() => result.current[0](null))
    expect(observer.disconnect).toHaveBeenCalled()

    act(() => result.current[0](element(600)))
    const next = FakeResizeObserver.instances.at(-1)!
    unmount()
    expect(next.disconnect).toHaveBeenCalled()
  })
})
