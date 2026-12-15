import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COPIED_FOR_MS, useCopied } from './useCopied'

describe('useCopied', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('is true for two seconds once marked, then false again', () => {
    const { result } = renderHook(() => useCopied())
    expect(result.current[0]).toBe(false)

    act(() => result.current[1]())
    expect(result.current[0]).toBe(true)
    act(() => vi.advanceTimersByTime(COPIED_FOR_MS - 1))
    expect(result.current[0]).toBe(true)
    act(() => vi.advanceTimersByTime(1))

    expect(result.current[0]).toBe(false)
    expect(COPIED_FOR_MS).toBe(2000)
  })

  it('starts its two seconds again when marked again', () => {
    const { result } = renderHook(() => useCopied())

    act(() => result.current[1]())
    act(() => vi.advanceTimersByTime(1500))
    act(() => result.current[1]())
    act(() => vi.advanceTimersByTime(1500))

    expect(result.current[0]).toBe(true)
  })

  it('keeps one function to mark with, so a listener that holds it is not added again', () => {
    const { result, rerender } = renderHook(() => useCopied())
    const mark = result.current[1]
    act(() => mark())
    rerender()
    expect(result.current[1]).toBe(mark)
  })

  it('leaves no timer behind when its component goes', () => {
    const { result, unmount } = renderHook(() => useCopied())
    act(() => result.current[1]())
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
