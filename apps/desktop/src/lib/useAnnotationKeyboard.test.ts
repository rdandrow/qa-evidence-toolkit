import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, renderHook } from '@testing-library/react'
import { useAnnotationKeyboard } from './useAnnotationKeyboard'

function setup(enabled = true) {
  const onDelete = vi.fn()
  const onDeselect = vi.fn()
  const hook = renderHook(() => useAnnotationKeyboard({ onDelete, onDeselect, enabled }))
  return { onDelete, onDeselect, hook }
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
    ['a select', () => document.createElement('select')],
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

  it('does nothing while disabled', () => {
    const { onDelete, onDeselect } = setup(false)

    fireEvent.keyDown(window, { key: 'Delete' })
    fireEvent.keyDown(window, { key: 'Escape' })

    expect(onDelete).not.toHaveBeenCalled()
    expect(onDeselect).not.toHaveBeenCalled()
  })

  it('stops listening after unmount', () => {
    const { onDelete, hook } = setup()

    hook.unmount()
    fireEvent.keyDown(window, { key: 'Delete' })

    expect(onDelete).not.toHaveBeenCalled()
  })
})
