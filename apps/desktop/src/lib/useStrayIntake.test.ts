import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createEvent, fireEvent, renderHook } from '@testing-library/react'
import { STILL_LOADING, useActiveSlotStore } from '../store/activeSlot'
import { useAppViewStore } from '../store/appView'
import { useImageSlotsStore } from '../store/imageSlots'
import { useLayoutModeStore } from '../store/layoutMode'
import { useNoticeStore } from '../store/notice'
import { NO_IMAGE_TO_PASTE, NO_SLOT_FOR_DROP, NO_SLOT_FOR_PASTE, SCREENSHOTS_GO_IN_COMPARE, useStrayIntake } from './useStrayIntake'

const image = { name: 'shot.png', dataUrl: 'data:image/png;base64,abc', width: 100, height: 50 }
const file = new File(['bytes'], 'pasted.png', { type: 'image/png' })
const imageItem = { kind: 'file', type: 'image/png', getAsFile: () => file }
const textItem = { kind: 'string', type: 'text/plain', getAsFile: () => null }

const notice = () => useNoticeStore.getState().notice

function paste(items: unknown[], target: Element = document.body) {
  const event = Object.assign(new Event('paste', { bubbles: true, cancelable: true }), { clipboardData: { items } })
  target.dispatchEvent(event)
  return event
}

function drag(type: 'drop' | 'dragOver', types: string[], target: Element = document.body) {
  const event = createEvent[type](target, { dataTransfer: { types, files: types.includes('Files') ? [file] : [] } })
  fireEvent(target, event)
  return event
}

function textField() {
  const field = document.createElement('input')
  field.type = 'text'
  document.body.append(field)
  return field
}

describe('useStrayIntake', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    useImageSlotsStore.setState({ slots: { A: image, B: image } })
    useActiveSlotStore.setState({ active: null, loading: [] })
    useNoticeStore.setState({ notice: null })
    useAppViewStore.setState({ view: 'compare' })
  })

  describe('while Report shows', () => {
    beforeEach(() => {
      useImageSlotsStore.setState({ slots: { A: null, B: null } })
      useAppViewStore.setState({ view: 'report' })
    })

    it('says that a pasted screenshot goes in Compare, even with a slot free', () => {
      renderHook(() => useStrayIntake())

      paste([imageItem])

      expect(notice()).toMatchObject({ message: SCREENSHOTS_GO_IN_COMPARE, tone: 'error' })
    })

    it('says the same of a dropped file, and keeps it from replacing the page', () => {
      renderHook(() => useStrayIntake())

      expect(drag('drop', ['Files']).defaultPrevented).toBe(true)

      expect(notice()).toMatchObject({ message: SCREENSHOTS_GO_IN_COMPARE, tone: 'error' })
    })

    it('takes the problem away once Compare shows: it said to switch there', () => {
      renderHook(() => useStrayIntake())
      paste([imageItem])

      useAppViewStore.getState().setView('compare')

      expect(notice()).toBeNull()
    })

    it('leaves a confirmation in the header when the tab changes', () => {
      renderHook(() => useStrayIntake())
      useNoticeStore.getState().show('Copied the report as Markdown', 'info')

      useAppViewStore.getState().setView('compare')

      expect(notice()).toMatchObject({ message: 'Copied the report as Markdown' })
    })

    it('leaves text pasted in a field to the field', () => {
      renderHook(() => useStrayIntake())

      paste([textItem], textField())

      expect(notice()).toBeNull()
    })
  })

  describe('a drop no slot takes', () => {
    it.each([['a file', ['Files']], ['a link', ['text/uri-list', 'text/plain']]])(
      'keeps %s from replacing the page, and says where to drop it',
      (_, types) => {
        renderHook(() => useStrayIntake())

        expect(drag('dragOver', types).defaultPrevented).toBe(true)
        expect(drag('drop', types).defaultPrevented).toBe(true)

        expect(notice()).toMatchObject({ message: NO_SLOT_FOR_DROP, tone: 'error' })
      },
    )

    it('leaves dragged text to the browser, and a link to the text field it is dropped in', () => {
      renderHook(() => useStrayIntake())

      expect(drag('drop', ['text/plain']).defaultPrevented).toBe(false)
      expect(drag('drop', ['text/uri-list'], textField()).defaultPrevented).toBe(false)

      expect(notice()).toBeNull()
    })

    it('keeps a file out even over a text field, where the browser would still open it', () => {
      renderHook(() => useStrayIntake())

      expect(drag('drop', ['Files'], textField()).defaultPrevented).toBe(true)
    })

    it('says nothing about a drop a slot took, and clears the last message', () => {
      renderHook(() => useStrayIntake())
      useNoticeStore.getState().show(NO_SLOT_FOR_DROP, 'error')
      const slot = document.createElement('div')
      slot.addEventListener('drop', (event) => event.preventDefault())
      document.body.append(slot)

      drag('drop', ['Files'], slot)

      expect(notice()).toBeNull()
    })
  })

  describe('a paste', () => {
    it('says what to do when every slot is full and none was pressed', () => {
      renderHook(() => useStrayIntake())

      paste([imageItem])

      expect(notice()).toMatchObject({ message: NO_SLOT_FOR_PASTE, tone: 'error' })
    })

    it.each([
      ['there is an empty slot', () => useImageSlotsStore.setState({ slots: { A: image, B: null } })],
      ['a slot was pressed', () => useActiveSlotStore.setState({ active: 'A' })],
    ])('clears the last message when %s', (_, arrange) => {
      arrange()
      renderHook(() => useStrayIntake())
      useNoticeStore.getState().show(NO_SLOT_FOR_PASTE, 'error')

      paste([imageItem])

      expect(notice()).toBeNull()
    })

    it('says so when the clipboard holds no image', () => {
      renderHook(() => useStrayIntake())

      paste([textItem])

      expect(notice()).toMatchObject({ message: NO_IMAGE_TO_PASTE, tone: 'error' })
    })

    it.each([['text', [textItem]], ['text with an image', [textItem, imageItem]]])(
      'leaves %s pasted into a text field alone',
      (_, items) => {
        renderHook(() => useStrayIntake())

        const event = paste(items, textField())

        expect(notice()).toBeNull()
        expect(event.defaultPrevented).toBe(false)
      },
    )
  })

  describe('a problem in the header', () => {
    it.each([
      ['an image is cleared', () => useImageSlotsStore.getState().clearSlot('A')],
      ['a slot is added', () => useImageSlotsStore.getState().addSlot()],
      ['an image starts loading', () => useActiveSlotStore.getState().setLoading('A', true)],
      ['the normalization mode changes', () => useLayoutModeStore.getState().setMode('fit')],
    ])('goes when %s: the user has moved on, and it may no longer be true', (_, change) => {
      useLayoutModeStore.setState({ mode: 'match-height' })
      renderHook(() => useStrayIntake())
      useNoticeStore.getState().show(NO_SLOT_FOR_PASTE, 'error')

      change()

      expect(notice()).toBeNull()
    })

    it('stays when an image that was on the way arrives, or it would go before it is read', () => {
      useImageSlotsStore.setState({ slots: { A: image, B: null } })
      useActiveSlotStore.setState({ loading: ['B'] })
      renderHook(() => useStrayIntake())
      useNoticeStore.getState().show(NO_SLOT_FOR_DROP, 'error')

      useImageSlotsStore.getState().setSlotImage('B', image)
      useActiveSlotStore.getState().setLoading('B', false)

      expect(notice()).not.toBeNull()
    })

    it('goes when it was about images still loading, once the last one is in', () => {
      useActiveSlotStore.setState({ loading: ['A', 'B'] })
      renderHook(() => useStrayIntake())
      useNoticeStore.getState().show(`Couldn't export: ${STILL_LOADING}`, 'error')

      useActiveSlotStore.getState().setLoading('A', false)
      expect(notice()).not.toBeNull()

      useActiveSlotStore.getState().setLoading('B', false)
      expect(notice()).toBeNull()
    })

    it('stays when a slot is only pressed, to be read while doing what it says', () => {
      renderHook(() => useStrayIntake())
      useNoticeStore.getState().show(NO_SLOT_FOR_PASTE, 'error')

      useActiveSlotStore.getState().setActive('A')

      expect(notice()).not.toBeNull()
    })
  })

  it('stops listening when it goes', () => {
    const { unmount } = renderHook(() => useStrayIntake())
    unmount()
    useNoticeStore.getState().show(NO_SLOT_FOR_PASTE, 'error')
    useImageSlotsStore.getState().clearSlot('A')
    expect(notice()).not.toBeNull()
    useNoticeStore.getState().clear()
    const show = vi.spyOn(useNoticeStore.getState(), 'show')

    expect(drag('drop', ['Files']).defaultPrevented).toBe(false)
    paste([imageItem])

    expect(show).not.toHaveBeenCalled()
    expect(notice()).toBeNull()
  })
})
