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

  it('stops saying so when cleared, as when another copy starts', () => {
    const { result } = renderHook(() => useCopied())
    act(() => result.current[1]())

    act(() => result.current[2]())

    expect(result.current[0]).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('starts no timer when marked after its component has gone, as by a copy that finished late', () => {
    const { result, unmount } = renderHook(() => useCopied())
    const mark = result.current[1]
    unmount()

    mark()

    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps one function to mark with, so a listener that holds it is not added again', () => {
    const { result, rerender } = renderHook(() => useCopied())
    const [, mark, clear] = result.current
    act(() => mark())
    rerender()
    expect(result.current[1]).toBe(mark)
    expect(result.current[2]).toBe(clear)
  })

  it('leaves no timer behind when its component goes', () => {
    const { result, unmount } = renderHook(() => useCopied())
    act(() => result.current[1]())
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
