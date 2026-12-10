import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, renderHook } from '@testing-library/react'
import { useAnnotationKeyboard } from './useAnnotationKeyboard'
import { fakeDesktopApp } from '../test/fakeDesktopApp'

function setup(enabled = true, paused = false) {
  const onDelete = vi.fn()
  const onDeselect = vi.fn()
  const onUndo = vi.fn()
  const onRedo = vi.fn()
  const onExport = vi.fn()
  const onCopy = vi.fn()
  const hook = renderHook(() =>
    useAnnotationKeyboard({ onDelete, onDeselect, onUndo, onRedo, onExport, onCopy, enabled, paused }),
  )
  return { onDelete, onDeselect, onUndo, onRedo, onExport, onCopy, hook }
}

describe('useAnnotationKeyboard', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it.each(['Delete', 'Backspace'])('deletes the selection on %s', (key) => {
    const { onDelete, onDeselect } = setup()

    fireEvent.keyDown(window, { key })

    expect(onDelete).toHaveBeenCalledTimes(1)
    expect(onDeselect).not.toHaveBeenCalled()
  })

  it('deselects on Escape', () => {
    const { onDelete, onDeselect } = setup()

    fireEvent.keyDown(window, { key: 'Escape' })

    expect(onDeselect).toHaveBeenCalledTimes(1)
    expect(onDelete).not.toHaveBeenCalled()
  })

  it('ignores other keys', () => {
    const { onDelete, onDeselect } = setup()

    fireEvent.keyDown(window, { key: 'a' })

    expect(onDelete).not.toHaveBeenCalled()
    expect(onDeselect).not.toHaveBeenCalled()
  })

  it.each([
    ['an input', () => document.createElement('input')],
    [
      'a number input',
      () => {
        const input = document.createElement('input')
        input.type = 'number'
        return input
      },
    ],
    ['a textarea', () => document.createElement('textarea')],
    [
      'an editable element',
      () => {
        const div = document.createElement('div')
        div.setAttribute('contenteditable', 'true')
        return div
      },
    ],
  ])('leaves keys alone while typing in %s', (_, make) => {
    const { onDelete, onDeselect } = setup()
    const field = make()
    document.body.append(field)

    fireEvent.keyDown(field, { key: 'Backspace' })
    fireEvent.keyDown(field, { key: 'Escape' })

    expect(onDelete).not.toHaveBeenCalled()
    expect(onDeselect).not.toHaveBeenCalled()
  })

  it.each([
    ['a select', () => document.createElement('select')],
    [
      'a color picker',
      () => {
        const input = document.createElement('input')
        input.type = 'color'
        return input
      },
    ],
    ['a button', () => document.createElement('button')],
  ])('still acts while %s has focus, since it takes no typing', (_, make) => {
    const { onDelete } = setup()
    const control = make()
    document.body.append(control)

    fireEvent.keyDown(control, { key: 'Delete' })

    expect(onDelete).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['⌘Z', { key: 'z', metaKey: true }],
    ['Ctrl+Z', { key: 'z', ctrlKey: true }],
  ])('undoes on %s, and keeps the browser from acting on it', (_, keys) => {
    const { onUndo, onRedo } = setup()

    const handled = !fireEvent.keyDown(window, keys)

    expect(onUndo).toHaveBeenCalledTimes(1)
    expect(onRedo).not.toHaveBeenCalled()
    expect(handled).toBe(true)
  })

  it.each([
    ['⇧⌘Z', { key: 'z', metaKey: true, shiftKey: true }],
    ['⇧⌘Z reported as a capital Z', { key: 'Z', metaKey: true, shiftKey: true }],
    ['Ctrl+Shift+Z', { key: 'Z', ctrlKey: true, shiftKey: true }],
    ['Ctrl+Y', { key: 'y', ctrlKey: true }],
  ])('redoes on %s', (_, keys) => {
    const { onUndo, onRedo } = setup()

    fireEvent.keyDown(window, keys)

    expect(onRedo).toHaveBeenCalledTimes(1)
    expect(onUndo).not.toHaveBeenCalled()
  })

  it.each([
    ['a plain Z', { key: 'z' }],
    ['⌥⌘Z', { key: 'z', metaKey: true, altKey: true }],
    ['⌘Y (not redo on macOS)', { key: 'y', metaKey: true }],
  ])('neither undoes nor redoes on %s', (_, keys) => {
    const { onUndo, onRedo } = setup()

    fireEvent.keyDown(window, keys)

    expect(onUndo).not.toHaveBeenCalled()
    expect(onRedo).not.toHaveBeenCalled()
  })

  it('leaves undo to a text field while typing in it', () => {
    const { onUndo, onRedo } = setup()
    const field = document.createElement('textarea')
    document.body.append(field)

    fireEvent.keyDown(field, { key: 'z', metaKey: true })
    fireEvent.keyDown(field, { key: 'z', metaKey: true, shiftKey: true })

    expect(onUndo).not.toHaveBeenCalled()
    expect(onRedo).not.toHaveBeenCalled()
  })

  it.each([
    ['⌘S', { key: 's', metaKey: true }],
    ['Ctrl+S', { key: 's', ctrlKey: true }],
  ])('exports on %s, instead of the browser saving the page', (_, keys) => {
    const { onExport, onCopy } = setup()

    const handled = !fireEvent.keyDown(window, keys)

    expect(onExport).toHaveBeenCalledTimes(1)
    expect(onCopy).not.toHaveBeenCalled()
    expect(handled).toBe(true)
  })

  it.each([
    ['⇧⌘C', { key: 'c', metaKey: true, shiftKey: true }],
    ['⇧⌘C reported as a capital C', { key: 'C', metaKey: true, shiftKey: true }],
    ['Ctrl+Shift+C', { key: 'C', ctrlKey: true, shiftKey: true }],
  ])('copies the image on %s, and keeps the browser from acting on it', (_, keys) => {
    const { onExport, onCopy } = setup()

    const handled = !fireEvent.keyDown(window, keys)

    expect(onCopy).toHaveBeenCalledTimes(1)
    expect(onExport).not.toHaveBeenCalled()
    expect(handled).toBe(true)
  })

  it.each([
    ['a plain S', { key: 's' }],
    ['⇧⌘S', { key: 's', metaKey: true, shiftKey: true }],
    ['⌥⌘S', { key: 's', metaKey: true, altKey: true }],
    ['⌘C, which is the text copy', { key: 'c', metaKey: true }],
    ['⌥⇧⌘C', { key: 'c', metaKey: true, shiftKey: true, altKey: true }],
  ])('neither exports nor copies on %s', (_, keys) => {
    const { onExport, onCopy } = setup()

    const handled = !fireEvent.keyDown(window, keys)

    expect(onExport).not.toHaveBeenCalled()
    expect(onCopy).not.toHaveBeenCalled()
    expect(handled).toBe(false)
  })

  it('does it once while the keys are held: auto-repeat is ignored, but kept from the browser', () => {
    const { onExport, onCopy } = setup()

    fireEvent.keyDown(window, { key: 's', metaKey: true })
    const exportRepeat = !fireEvent.keyDown(window, { key: 's', metaKey: true, repeat: true })
    fireEvent.keyDown(window, { key: 'c', metaKey: true, shiftKey: true })
    fireEvent.keyDown(window, { key: 'c', metaKey: true, shiftKey: true, repeat: true })

    expect(onExport).toHaveBeenCalledTimes(1)
    expect(onCopy).toHaveBeenCalledTimes(1)
    expect(exportRepeat).toBe(true)
  })

  it('exports and copies while typing in a text field, which has no use for those keys', () => {
    const { onExport, onCopy } = setup()
    const field = document.createElement('textarea')
    document.body.append(field)

    fireEvent.keyDown(field, { key: 's', metaKey: true })
    fireEvent.keyDown(field, { key: 'c', metaKey: true, shiftKey: true })

    expect(onExport).toHaveBeenCalledTimes(1)
    expect(onCopy).toHaveBeenCalledTimes(1)
  })

  it('does nothing while disabled', () => {
    const { onDelete, onDeselect, onUndo, onExport, onCopy } = setup(false)

    fireEvent.keyDown(window, { key: 'Delete' })
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.keyDown(window, { key: 'z', metaKey: true })
    fireEvent.keyDown(window, { key: 's', metaKey: true })
    fireEvent.keyDown(window, { key: 'c', metaKey: true, shiftKey: true })

    expect(onDelete).not.toHaveBeenCalled()
    expect(onDeselect).not.toHaveBeenCalled()
    expect(onUndo).not.toHaveBeenCalled()
    expect(onExport).not.toHaveBeenCalled()
    expect(onCopy).not.toHaveBeenCalled()
  })

  it('stops listening after unmount', () => {
    const { onDelete, hook } = setup()

    hook.unmount()
    fireEvent.keyDown(window, { key: 'Delete' })

    expect(onDelete).not.toHaveBeenCalled()
  })

  describe('while paused (the shortcuts panel is open)', () => {
    it('acts on no shortcut', () => {
      const { hook, ...handlers } = setup(true, true)

      for (const key of ['Delete', 'Backspace', 'Escape']) fireEvent.keyDown(window, { key })
      fireEvent.keyDown(window, { key: 'z', metaKey: true })
      fireEvent.keyDown(window, { key: 'z', metaKey: true, shiftKey: true })
      fireEvent.keyDown(window, { key: 's', metaKey: true })
      fireEvent.keyDown(window, { key: 'c', metaKey: true, shiftKey: true })

      for (const handler of Object.values(handlers)) expect(handler).not.toHaveBeenCalled()
      hook.unmount()
    })

    it('still keeps ⌘S from opening the browser’s own save dialog', () => {
      setup(true, true)

      const handled = !fireEvent.keyDown(window, { key: 's', metaKey: true })

      expect(handled).toBe(true)
    })
  })

  it.each([
    ['a Mac', 'MacIntel', { ctrlKey: true, key: 'z' }, 'onUndo'],
    ['a Mac', 'MacIntel', { ctrlKey: true, key: 's' }, 'onExport'],
    ['Windows', 'Win32', { ctrlKey: true, key: 'y' }, 'onRedo'],
  ] as const)('still hears the keys the menu does not have, on %s', (_, platform, key, handler) => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform)
    fakeDesktopApp()
    const all = setup()

    fireEvent.keyDown(window, key)

    expect(all[handler]).toHaveBeenCalledTimes(1)
  })

  it('leaves the keys the desktop app has in its menu to the menu, and keeps the rest', () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel')
    fakeDesktopApp()
    const { onDelete, onDeselect, onUndo, onRedo, onExport, onCopy } = setup()

    const keys = [
      { key: 'z', metaKey: true },
      { key: 'z', metaKey: true, shiftKey: true },
      { key: 's', metaKey: true },
      { key: 'c', metaKey: true, shiftKey: true },
    ]
    // Not prevented either: a key the page has handled might never reach the menu.
    expect(keys.map((key) => fireEvent.keyDown(window, key))).toEqual([true, true, true, true])
    for (const handler of [onUndo, onRedo, onExport, onCopy]) expect(handler).not.toHaveBeenCalled()

    fireEvent.keyDown(window, { key: 'Delete' })
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onDelete).toHaveBeenCalledTimes(1)
    expect(onDeselect).toHaveBeenCalledTimes(1)
  })
})
