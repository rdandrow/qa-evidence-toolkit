import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, renderHook } from '@testing-library/react'
import { useAnnotationKeyboard } from './useAnnotationKeyboard'

function setup(enabled = true) {
  const onDelete = vi.fn()
  const onDeselect = vi.fn()
  const onUndo = vi.fn()
  const onRedo = vi.fn()
  const hook = renderHook(() =>
    useAnnotationKeyboard({ onDelete, onDeselect, onUndo, onRedo, enabled }),
  )
  return { onDelete, onDeselect, onUndo, onRedo, hook }
}

describe('useAnnotationKeyboard', () => {
  afterEach(() => {
    cleanup()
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

  it('does nothing while disabled', () => {
    const { onDelete, onDeselect, onUndo } = setup(false)

    fireEvent.keyDown(window, { key: 'Delete' })
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.keyDown(window, { key: 'z', metaKey: true })

    expect(onDelete).not.toHaveBeenCalled()
    expect(onDeselect).not.toHaveBeenCalled()
    expect(onUndo).not.toHaveBeenCalled()
  })

  it('stops listening after unmount', () => {
    const { onDelete, hook } = setup()

    hook.unmount()
    fireEvent.keyDown(window, { key: 'Delete' })

    expect(onDelete).not.toHaveBeenCalled()
  })
})
