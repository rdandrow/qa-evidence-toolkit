import { fireEvent, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeDesktopApp } from '../test/fakeDesktopApp'
import { useReportKeyboard } from './useReportKeyboard'

/** Presses a key on the window; true when the page took it from the browser. */
const press = (init: KeyboardEventInit, target: Window | Element = window) => !fireEvent.keyDown(target, init)

describe('useReportKeyboard', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.replaceChildren()
  })

  it.each([{ key: 's', metaKey: true }, { key: 's', ctrlKey: true }, { key: 'S', ctrlKey: true }])(
    'exports on %j, and keeps the browser’s Save Page away',
    (key) => {
      const onExport = vi.fn<() => void>()
      renderHook(() => useReportKeyboard({ onExport }))

      expect(press(key)).toBe(true)

      expect(onExport).toHaveBeenCalledTimes(1)
    },
  )

  it('exports while a field is being typed in: the key means nothing to a text field', () => {
    const onExport = vi.fn<() => void>()
    renderHook(() => useReportKeyboard({ onExport }))
    const field = document.body.appendChild(document.createElement('textarea'))

    press({ key: 's', ctrlKey: true }, field)

    expect(onExport).toHaveBeenCalledTimes(1)
  })

  it.each([
    { key: 's' },
    { key: 's', ctrlKey: true, shiftKey: true },
    { key: 's', ctrlKey: true, altKey: true },
    { key: 'c', ctrlKey: true, shiftKey: true },
    { key: 'z', ctrlKey: true },
    { key: 'Backspace' },
    { key: 'Escape' },
  ])('leaves %j alone: only export is Report’s', (key) => {
    const onExport = vi.fn<() => void>()
    renderHook(() => useReportKeyboard({ onExport }))

    expect(press(key)).toBe(false)

    expect(onExport).not.toHaveBeenCalled()
  })

  it('exports once while the keys are held', () => {
    const onExport = vi.fn<() => void>()
    renderHook(() => useReportKeyboard({ onExport }))

    press({ key: 's', ctrlKey: true })
    expect(press({ key: 's', ctrlKey: true, repeat: true })).toBe(true)

    expect(onExport).toHaveBeenCalledTimes(1)
  })

  it('takes the key and does nothing while the shortcuts panel has the keyboard', () => {
    const onExport = vi.fn<() => void>()
    renderHook(() => useReportKeyboard({ onExport, paused: true }))

    expect(press({ key: 's', ctrlKey: true })).toBe(true)

    expect(onExport).not.toHaveBeenCalled()
  })

  it('leaves the key to the browser while there is nothing to export', () => {
    const onExport = vi.fn<() => void>()
    renderHook(() => useReportKeyboard({ onExport, enabled: false }))

    expect(press({ key: 's', ctrlKey: true })).toBe(false)

    expect(onExport).not.toHaveBeenCalled()
  })

  it('leaves the menu’s key to the menu in the desktop app, which sends a command instead', () => {
    fakeDesktopApp()
    vi.stubGlobal('navigator', { platform: 'MacIntel', userAgent: '' })
    const onExport = vi.fn<() => void>()
    renderHook(() => useReportKeyboard({ onExport }))

    expect(press({ key: 's', metaKey: true })).toBe(false)

    expect(onExport).not.toHaveBeenCalled()
  })

  it('stops listening when Report goes', () => {
    const onExport = vi.fn<() => void>()
    renderHook(() => useReportKeyboard({ onExport })).unmount()

    press({ key: 's', ctrlKey: true })

    expect(onExport).not.toHaveBeenCalled()
  })
})
