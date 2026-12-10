import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useSlotPaste } from './useSlotPaste'
import { useActiveSlotStore } from '../store/activeSlot'
import { useShortcutsHelpStore } from '../store/shortcutsHelp'
import { useImageSlotsStore, type SlotId } from '../store/imageSlots'

const image = { name: 'shot.png', dataUrl: 'data:image/png;base64,abc', width: 100, height: 50 }
const file = new File(['bytes'], 'pasted.png', { type: 'image/png' })

function paste(target: EventTarget = document.body, items: unknown[] = [{ kind: 'file', type: 'image/png', getAsFile: () => file }]) {
  const event = Object.assign(new Event('paste', { bubbles: true, cancelable: true }), {
    clipboardData: { items },
  })
  target.dispatchEvent(event)
  return event
}

describe('useSlotPaste', () => {
  let zone: HTMLDivElement

  beforeEach(() => {
    useImageSlotsStore.setState({ slots: { A: null, B: null } })
    useActiveSlotStore.setState({ active: null, loading: [] })
    zone = document.body.appendChild(document.createElement('div'))
  })

  afterEach(() => zone.remove())

  function mount(slot: SlotId) {
    const onFile = vi.fn<(file: File) => void>()
    const hook = renderHook(() => useSlotPaste(slot, { current: zone }, onFile))
    return { onFile, ...hook }
  }

  it('takes a pasted image when its slot is the paste target, and marks the paste as handled', () => {
    const { onFile } = mount('A')

    const event = paste()

    expect(onFile).toHaveBeenCalledExactlyOnceWith(file)
    expect(event.defaultPrevented).toBe(true)
  })

  it('leaves the image for another slot when its own is not the target', () => {
    const { onFile } = mount('B')

    const event = paste()

    expect(onFile).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(false)
  })

  it('takes the image for a full slot that is active', () => {
    useImageSlotsStore.setState({ slots: { A: image, B: image } })
    useActiveSlotStore.setState({ active: 'B' })
    const { onFile } = mount('B')

    paste()

    expect(onFile).toHaveBeenCalledExactlyOnceWith(file)
  })

  it('skips a slot that is still loading', () => {
    useActiveSlotStore.setState({ loading: ['A'] })
    const a = mount('A')
    const b = mount('B')

    paste()

    expect(a.onFile).not.toHaveBeenCalled()
    expect(b.onFile).toHaveBeenCalledExactlyOnceWith(file)
  })

  it('ignores a paste another listener already handled', () => {
    const { onFile } = mount('A')
    const handled = (event: Event) => event.preventDefault()
    document.body.addEventListener('paste', handled)

    paste()
    document.body.removeEventListener('paste', handled)

    expect(onFile).not.toHaveBeenCalled()
  })

  it('leaves a paste with no image to the browser', () => {
    const { onFile } = mount('A')

    const text = paste(document.body, [{ kind: 'string', type: 'text/plain', getAsFile: () => null }])

    expect(onFile).not.toHaveBeenCalled()
    expect(text.defaultPrevented).toBe(false)
  })

  it('leaves text pasted into a text field to that field, even when an image came with it', () => {
    const { onFile } = mount('A')
    const field = document.body.appendChild(document.createElement('textarea'))

    const typed = paste(field, [
      { kind: 'string', type: 'text/plain', getAsFile: () => null },
      { kind: 'file', type: 'image/png', getAsFile: () => file },
    ])
    field.remove()

    expect(onFile).not.toHaveBeenCalled()
    expect(typed.defaultPrevented).toBe(false)
  })

  it('takes a screenshot pasted while a text field has focus, such as a slot’s label', () => {
    const { onFile } = mount('A')
    const field = document.body.appendChild(document.createElement('input'))
    field.type = 'text'

    const event = paste(field)
    field.remove()

    expect(onFile).toHaveBeenCalledExactlyOnceWith(file)
    expect(event.defaultPrevented).toBe(true)
  })

  it('stops its slot being active when something outside its zone is pressed', () => {
    useActiveSlotStore.setState({ active: 'A' })
    mount('A')

    zone.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(useActiveSlotStore.getState().active).toBe('A')
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))

    expect(useActiveSlotStore.getState().active).toBeNull()
  })

  it('leaves another slot active when something is pressed', () => {
    useActiveSlotStore.setState({ active: 'B' })
    mount('A')

    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))

    expect(useActiveSlotStore.getState().active).toBe('B')
  })

  it('stops its slot being active on Escape', () => {
    useActiveSlotStore.setState({ active: 'A' })
    mount('A')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    expect(useActiveSlotStore.getState().active).toBe('A')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))

    expect(useActiveSlotStore.getState().active).toBeNull()
  })

  it('stops its slot being active when the keyboard focus moves to something outside its zone', () => {
    useActiveSlotStore.setState({ active: 'A' })
    mount('A')
    const inside = zone.appendChild(document.createElement('button'))
    const outside = document.body.appendChild(document.createElement('button'))

    inside.focus()
    expect(useActiveSlotStore.getState().active).toBe('A')
    outside.focus()
    outside.remove()

    expect(useActiveSlotStore.getState().active).toBeNull()
  })

  it('calls the latest callback after a re-render', () => {
    const first = vi.fn<(file: File) => void>()
    const second = vi.fn<(file: File) => void>()
    const { rerender } = renderHook(({ onFile }) => useSlotPaste('A', { current: zone }, onFile), {
      initialProps: { onFile: first },
    })

    rerender({ onFile: second })
    paste()

    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledExactlyOnceWith(file)
  })

  it('stops listening when unmounted', () => {
    const { onFile, unmount } = mount('A')

    unmount()
    paste()

    expect(onFile).not.toHaveBeenCalled()
  })

  it('stays the target while the shortcuts panel has the focus, and after it closes', () => {
    mount('A')
    useActiveSlotStore.getState().setActive('A')
    const elsewhere = document.body.appendChild(document.createElement('button'))

    useShortcutsHelpStore.setState({ open: true })
    elsewhere.focus()
    expect(useActiveSlotStore.getState().active).toBe('A')

    elsewhere.blur()
    useShortcutsHelpStore.setState({ open: false })
    expect(useActiveSlotStore.getState().active).toBe('A')

    elsewhere.focus()
    expect(useActiveSlotStore.getState().active).toBeNull()
    elsewhere.remove()
  })
})
