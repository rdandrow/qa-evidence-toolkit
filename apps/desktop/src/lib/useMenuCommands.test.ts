import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import type { MenuCommand } from './desktopApp'
import { useMenuCommands } from './useMenuCommands'
import { fakeDesktopApp } from '../test/fakeDesktopApp'

const handlers = () => ({
  onExport: vi.fn<() => void>(),
  onCopy: vi.fn<() => void>(),
  onUndo: vi.fn<() => void>(),
  onRedo: vi.fn<() => void>(),
  onOpen: vi.fn<() => void>(),
  onShortcuts: vi.fn<() => void>(),
})

describe('useMenuCommands', () => {
  // jsdom has no execCommand.
  const execCommand = vi.fn<(command: string) => boolean>(() => true)
  beforeEach(() => {
    document.execCommand = execCommand
  })
  afterEach(() => {
    execCommand.mockClear()
    document.body.replaceChildren()
  })

  it.each<[MenuCommand, keyof ReturnType<typeof handlers>]>([
    ['export', 'onExport'],
    ['copy', 'onCopy'],
    ['undo', 'onUndo'],
    ['redo', 'onRedo'],
    ['open', 'onOpen'],
    ['shortcuts', 'onShortcuts'],
  ])('does %s when its menu item is chosen', (command, name) => {
    const app = fakeDesktopApp()
    const all = handlers()
    renderHook(() => useMenuCommands({ ...all, hasImage: true }))

    app.choose(command)

    expect(all[name]).toHaveBeenCalledTimes(1)
    expect(Object.values(all).reduce((calls, handler) => calls + handler.mock.calls.length, 0)).toBe(1)
  })

  it.each(['undo', 'redo'] as const)('leaves %s to the text field being typed in', (command) => {
    const app = fakeDesktopApp()
    const all = handlers()
    renderHook(() => useMenuCommands({ ...all, hasImage: true }))
    const field = document.body.appendChild(document.createElement('textarea'))
    field.focus()

    app.choose(command)

    expect(execCommand).toHaveBeenCalledExactlyOnceWith(command)
    expect(all.onUndo).not.toHaveBeenCalled()
    expect(all.onRedo).not.toHaveBeenCalled()
  })

  it('opens images and shows the shortcuts before there is an image, and does nothing else', () => {
    const app = fakeDesktopApp()
    const all = handlers()
    renderHook(() => useMenuCommands({ ...all, hasImage: false }))

    for (const command of ['export', 'copy', 'undo', 'redo', 'open', 'shortcuts'] as const) app.choose(command)

    expect(all.onOpen).toHaveBeenCalledTimes(1)
    expect(all.onShortcuts).toHaveBeenCalledTimes(1)
    for (const name of ['onExport', 'onCopy', 'onUndo', 'onRedo'] as const) expect(all[name]).not.toHaveBeenCalled()
  })

  it('leaves the canvas alone while something covers it (the shortcuts panel)', () => {
    const app = fakeDesktopApp()
    const all = handlers()
    renderHook(() => useMenuCommands({ ...all, hasImage: true, paused: true }))

    for (const command of ['export', 'copy', 'undo', 'redo', 'open', 'shortcuts'] as const) app.choose(command)

    for (const name of ['onExport', 'onCopy', 'onUndo', 'onRedo'] as const) expect(all[name]).not.toHaveBeenCalled()
    expect(all.onOpen).toHaveBeenCalledTimes(1)
    expect(all.onShortcuts).toHaveBeenCalledTimes(1)
  })

  it('tells the menu when there is an image to export', () => {
    const app = fakeDesktopApp()
    const all = handlers()
    const { rerender } = renderHook(({ hasImage }) => useMenuCommands({ ...all, hasImage }), {
      initialProps: { hasImage: false },
    })
    rerender({ hasImage: true })
    expect(app.setHasImage.mock.calls).toEqual([[false], [true]])
  })

  it('listens once, and stops when it goes', () => {
    const app = fakeDesktopApp()
    const { rerender, unmount } = renderHook(() => useMenuCommands({ ...handlers(), hasImage: true }))
    rerender()
    expect(app.handlers.size).toBe(1)
    unmount()
    expect(app.handlers.size).toBe(0)
  })

  it('does nothing in a browser', () => {
    expect(() => renderHook(() => useMenuCommands({ ...handlers(), hasImage: true }))).not.toThrow()
  })
})
