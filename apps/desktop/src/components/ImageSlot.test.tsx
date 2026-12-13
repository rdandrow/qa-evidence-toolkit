import { describe, expect, it, beforeEach, afterEach } from 'vitest'
import { fireEvent, act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ImageSlot } from './ImageSlot'
import { dropOnSlot } from '../lib/slotDrop'
import { useImageSlotsStore } from '../store/imageSlots'
import { useActiveSlotStore } from '../store/activeSlot'
import { useSlotErrorsStore } from '../store/slotLoads'
import { DEFAULT_LABELS, LABEL_COUNTER_FROM, LABEL_MAX_LENGTH, useSlotLabelsStore } from '../store/slotLabels'

/** Loads held back by the fake image (any WebP), for a test to finish in the order it wants. */
let heldLoads: FakeImage[] = []

class FakeImage {
  width = 0
  height = 0
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  set src(value: string) {
    if (value.startsWith('data:image/gif')) {
      queueMicrotask(() => this.onerror?.())
      return
    }
    if (value.startsWith('data:image/webp')) {
      heldLoads.push(this)
      return
    }
    this.width = 200
    this.height = 100
    queueMicrotask(() => this.onload?.())
  }
}

function makeImageFile(name = 'shot.png') {
  return new File(['fake-bytes'], name, { type: 'image/png' })
}

function makeTextFile(name = 'notes.txt') {
  return new File(['hello'], name, { type: 'text/plain' })
}

describe('ImageSlot', () => {
  const originalImage = globalThis.Image

  beforeEach(() => {
    // @ts-expect-error -- test double for the DOM Image constructor
    globalThis.Image = FakeImage
    useImageSlotsStore.setState({ slots: { A: null, B: null } })
    useActiveSlotStore.setState({ active: null, loading: [] })
    useSlotLabelsStore.setState({ labels: { ...DEFAULT_LABELS } })
    useSlotErrorsStore.setState({ errors: {} })
    heldLoads = []
  })

  describe('when its card leaves the page (another tab is shown) and comes back', () => {
    it('still puts an image that was on the way in the slot', async () => {
      const { unmount } = render(<ImageSlot slot="A" />)
      fireDrop(screen.getByTestId('slot-A-dropzone'), [new File(['x'], 'big.webp', { type: 'image/webp' })])
      await waitFor(() => expect(heldLoads).toHaveLength(1))

      unmount()
      heldLoads[0].width = 50
      heldLoads[0].height = 50
      heldLoads[0].onload?.()

      await waitFor(() => expect(useImageSlotsStore.getState().slots.A?.name).toBe('big.webp'))
      expect(useActiveSlotStore.getState().loading).toEqual([])
    })

    it('still says why the last file was refused', async () => {
      const { unmount } = render(<ImageSlot slot="A" />)
      fireDrop(screen.getByTestId('slot-A-dropzone'), [makeTextFile()])
      expect(await screen.findByRole('alert')).toHaveTextContent('That file is not an image.')

      unmount()
      render(<ImageSlot slot="A" />)

      expect(screen.getByRole('alert')).toHaveTextContent('That file is not an image.')
    })

    it('stays the paste target it was', () => {
      useActiveSlotStore.setState({ active: 'A' })
      const { unmount } = render(<ImageSlot slot="A" />)

      unmount()

      expect(useActiveSlotStore.getState().active).toBe('A')
    })
  })

  afterEach(() => {
    globalThis.Image = originalImage
  })

  it('shows a placeholder prompt when empty', () => {
    render(<ImageSlot slot="A" />)

    expect(screen.getByRole('textbox', { name: 'Image label' })).toHaveValue('Expected')
    expect(screen.getByText(/paste, drop, or choose/i)).toBeInTheDocument()
  })

  describe('its label', () => {
    it('is edited in place, and is what the canvas will draw', async () => {
      const user = userEvent.setup()
      render(<ImageSlot slot="B" />)
      const field = screen.getByRole('textbox', { name: 'Image label' })

      await user.clear(field)
      await user.type(field, 'Build 1.3')

      expect(field).toHaveValue('Build 1.3')
      expect(useSlotLabelsStore.getState().labels).toEqual({ ...DEFAULT_LABELS, B: 'Build 1.3' })
    })

    it('names the slot, its file input and its preview', async () => {
      useSlotLabelsStore.getState().setLabel('A', 'Figma')
      render(<ImageSlot slot="A" />)

      expect(screen.getByRole('group', { name: 'Figma' })).toBe(screen.getByTestId('slot-A-dropzone'))
      expect(screen.getByLabelText('Choose file for Figma')).toBeInTheDocument()
      fireDrop(screen.getByTestId('slot-A-dropzone'), [makeImageFile()])
      expect(await screen.findByRole('img', { name: 'Figma screenshot' })).toBeInTheDocument()
    })

    it('still names the slot when the label is blank', () => {
      useSlotLabelsStore.getState().setLabel('B', '  ')
      render(<ImageSlot slot="B" />)

      expect(screen.getByRole('group', { name: 'Actual' })).toBeInTheDocument()
      expect(screen.getByRole('textbox', { name: 'Image label' })).toHaveAttribute('placeholder', 'Add a label')
    })

    it('stops at the longest label that fits above an image', () => {
      render(<ImageSlot slot="A" />)

      expect(screen.getByRole('textbox', { name: 'Image label' })).toHaveAttribute('maxlength', String(LABEL_MAX_LENGTH))
    })

    it('counts the characters once it is close to the longest', () => {
      render(<ImageSlot slot="A" />)
      const field = screen.getByRole('textbox', { name: 'Image label' })

      fireEvent.change(field, { target: { value: 'x'.repeat(LABEL_COUNTER_FROM - 1) } })
      expect(field).not.toHaveAccessibleDescription()

      fireEvent.change(field, { target: { value: 'x'.repeat(LABEL_COUNTER_FROM) } })
      expect(field).toHaveAccessibleDescription(`${LABEL_COUNTER_FROM}/${LABEL_MAX_LENGTH}`)
    })

    it('lets text be dragged into it: the slot only claims drags that carry files', () => {
      render(<ImageSlot slot="A" />)
      const field = screen.getByRole('textbox', { name: 'Image label' })
      const drag = (type: string, dataTransfer: object) => {
        const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { dataTransfer })
        field.dispatchEvent(event)
        return event
      }

      expect(drag('dragover', { types: ['text/plain'], files: [] }).defaultPrevented).toBe(false)
      expect(drag('drop', { types: ['text/plain'], files: [] }).defaultPrevented).toBe(false)
      expect(drag('dragover', { types: ['Files'], files: [] }).defaultPrevented).toBe(true)
    })

    it('can be pressed to edit without making the slot the paste target', () => {
      render(<ImageSlot slot="A" />)

      firePointerDown(screen.getByRole('textbox', { name: 'Image label' }))

      expect(screen.getByTestId('slot-A-dropzone')).not.toHaveAttribute('data-active')
    })
  })

  it('names the drop zone after its label, for assistive technology', () => {
    render(<ImageSlot slot="A" />)

    expect(screen.getByRole('group', { name: 'Expected' })).toBe(screen.getByTestId('slot-A-dropzone'))
  })

  it('loads a file chosen via the file picker into the slot', async () => {
    const user = userEvent.setup()
    render(<ImageSlot slot="A" />)

    const input = screen.getByLabelText(/expected/i, { selector: 'input[type="file"]' })
    await user.upload(input, makeImageFile())

    const preview = await screen.findByRole('img', { name: /expected/i })
    expect(preview).toHaveAttribute('src', expect.stringContaining('data:'))
    expect(useImageSlotsStore.getState().slots.A).not.toBeNull()
  })

  it('loads a dropped image file into the slot', async () => {
    render(<ImageSlot slot="B" />)
    const dropzone = screen.getByTestId('slot-B-dropzone')
    const file = makeImageFile('dropped.png')

    fireDrop(dropzone, [file])

    const preview = await screen.findByRole('img', { name: /actual/i })
    expect(preview).toBeInTheDocument()
    expect(useImageSlotsStore.getState().slots.B?.name).toBe('dropped.png')
  })

  it('loads a pasted image into the slot', async () => {
    render(<ImageSlot slot="A" />)
    const dropzone = screen.getByTestId('slot-A-dropzone')
    const file = makeImageFile('pasted.png')

    firePaste(dropzone, [{ kind: 'file', type: 'image/png', getAsFile: () => file }])

    const preview = await screen.findByRole('img', { name: /expected/i })
    expect(preview).toBeInTheDocument()
    expect(useImageSlotsStore.getState().slots.A?.name).toBe('pasted.png')
  })

  describe('pasting anywhere on the page', () => {
    const pasted = (name: string) => [{ kind: 'file', type: 'image/png', getAsFile: () => makeImageFile(name) }]
    const slotNames = () => {
      const { A, B } = useImageSlotsStore.getState().slots
      return { A: A?.name ?? null, B: B?.name ?? null }
    }

    function renderBoth() {
      render(
        <>
          <ImageSlot slot="A" />
          <ImageSlot slot="B" />
          <textarea aria-label="notes" />
        </>,
      )
    }

    it('fills the first empty slot, then the next', async () => {
      renderBoth()

      firePaste(document.body, pasted('one.png'))
      await waitFor(() => expect(slotNames()).toEqual({ A: 'one.png', B: null }))
      firePaste(document.body, pasted('two.png'))

      await waitFor(() => expect(slotNames()).toEqual({ A: 'one.png', B: 'two.png' }))
    })

    it('goes to the slot that was pressed, and marks it as active', async () => {
      renderBoth()
      const actual = screen.getByTestId('slot-B-dropzone')

      firePointerDown(actual)
      expect(actual).toHaveAttribute('data-active', 'true')
      expect(screen.getByTestId('slot-A-dropzone')).not.toHaveAttribute('data-active')
      firePaste(document.body, pasted('one.png'))

      await waitFor(() => expect(slotNames()).toEqual({ A: null, B: 'one.png' }))
    })

    it('replaces the image in an active slot, then goes back to the first empty one', async () => {
      useImageSlotsStore.getState().setSlotImage('A', { name: 'old.png', dataUrl: 'data:image/png;base64,old', width: 1, height: 1 })
      renderBoth()

      firePointerDown(screen.getByTestId('slot-A-dropzone'))
      firePaste(document.body, pasted('new.png'))
      await waitFor(() => expect(slotNames()).toEqual({ A: 'new.png', B: null }))
      expect(screen.getByTestId('slot-A-dropzone')).not.toHaveAttribute('data-active')
      firePaste(document.body, pasted('next.png'))

      await waitFor(() => expect(slotNames()).toEqual({ A: 'new.png', B: 'next.png' }))
    })

    it('gives one paste to one slot, even when the active slot is full and another is empty', async () => {
      useImageSlotsStore.getState().setSlotImage('A', { name: 'old.png', dataUrl: 'data:image/png;base64,old', width: 1, height: 1 })
      renderBoth()

      firePointerDown(screen.getByTestId('slot-A-dropzone'))
      firePaste(document.body, pasted('new.png'))
      await waitFor(() => expect(slotNames().A).toBe('new.png'))
      await new Promise((resolve) => setTimeout(resolve, 20))

      expect(slotNames()).toEqual({ A: 'new.png', B: null })
    })

    it('stops being active when something outside the slots is pressed', async () => {
      renderBoth()

      firePointerDown(screen.getByTestId('slot-B-dropzone'))
      firePointerDown(document.body)
      expect(screen.getByTestId('slot-B-dropzone')).not.toHaveAttribute('data-active')
      firePaste(document.body, pasted('one.png'))

      await waitFor(() => expect(slotNames()).toEqual({ A: 'one.png', B: null }))
    })

    it('is not changed by keyboard focus alone', async () => {
      const user = userEvent.setup()
      renderBoth()

      await user.tab()

      expect(screen.getByTestId('slot-A-dropzone')).toContainElement(document.activeElement as HTMLElement)
      expect(screen.getByTestId('slot-A-dropzone')).not.toHaveAttribute('data-active')
    })

    it('moves on from a slot once it takes an image another way', async () => {
      const user = userEvent.setup()
      renderBoth()
      const expected = screen.getByTestId('slot-A-dropzone')

      firePointerDown(expected)
      await user.upload(within(expected).getByLabelText(/expected/i), makeImageFile('picked.png'))
      await waitFor(() => expect(slotNames().A).toBe('picked.png'))
      expect(expected).not.toHaveAttribute('data-active')
      firePaste(document.body, pasted('pasted.png'))

      await waitFor(() => expect(slotNames()).toEqual({ A: 'picked.png', B: 'pasted.png' }))
    })

    it('sends a second paste to the next slot while the first is still loading', async () => {
      renderBoth()
      const slow = (name: string) => [
        { kind: 'file', type: 'image/webp', getAsFile: () => new File(['slow'], name, { type: 'image/webp' }) },
      ]

      firePaste(document.body, slow('first.webp'))
      firePaste(document.body, slow('second.webp'))
      await waitFor(() => expect(heldLoads).toHaveLength(2))
      const expected = screen.getByTestId('slot-A-dropzone')
      expect(expected).toHaveAttribute('aria-busy', 'true')
      expect(expected).toHaveTextContent('Loading…')
      for (const load of heldLoads) {
        load.width = 50
        load.height = 50
        load.onload?.()
      }

      await waitFor(() => expect(slotNames()).toEqual({ A: 'first.webp', B: 'second.webp' }))
      await waitFor(() => expect(expected).toHaveAttribute('aria-busy', 'false'))
      expect(expected).not.toHaveTextContent('Loading…')
    })

    it('frees a slot for the next paste when its load fails', async () => {
      renderBoth()

      firePaste(document.body, [
        { kind: 'file', type: 'image/gif', getAsFile: () => new File(['bad'], 'bad.gif', { type: 'image/gif' }) },
      ])
      await within(screen.getByTestId('slot-A-dropzone')).findByRole('alert')
      firePaste(document.body, pasted('good.png'))

      await waitFor(() => expect(slotNames()).toEqual({ A: 'good.png', B: null }))
    })

    it('frees a slot for the next paste when it is cleared mid-load', async () => {
      const user = userEvent.setup()
      useImageSlotsStore.getState().setSlotImage('A', { name: 'old.png', dataUrl: 'data:image/png;base64,old', width: 1, height: 1 })
      renderBoth()
      const expected = screen.getByTestId('slot-A-dropzone')
      fireDrop(expected, [new File(['slow'], 'slow.webp', { type: 'image/webp' })])
      await waitFor(() => expect(heldLoads).toHaveLength(1))

      await user.click(within(expected).getByRole('button', { name: /clear/i }))
      firePointerDown(document.body)
      firePaste(document.body, pasted('good.png'))

      await waitFor(() => expect(slotNames()).toEqual({ A: 'good.png', B: null }))
    })

    it('keeps a pressed slot as the target when its load fails, so a retry goes to the same slot', async () => {
      useImageSlotsStore.getState().setSlotImage('A', { name: 'old.png', dataUrl: 'data:image/png;base64,old', width: 1, height: 1 })
      renderBoth()
      const expected = screen.getByTestId('slot-A-dropzone')

      firePointerDown(expected)
      firePaste(document.body, [
        { kind: 'file', type: 'image/gif', getAsFile: () => new File(['bad'], 'bad.gif', { type: 'image/gif' }) },
      ])
      await within(expected).findByRole('alert')
      expect(expected).toHaveAttribute('data-active', 'true')
      firePaste(document.body, pasted('good.png'))

      await waitFor(() => expect(slotNames()).toEqual({ A: 'good.png', B: null }))
      expect(expected).not.toHaveAttribute('data-active')
    })

    it('lets a newer paste replace one still loading when no other slot is free', async () => {
      useImageSlotsStore.getState().setSlotImage('B', { name: 'old.png', dataUrl: 'data:image/png;base64,old', width: 1, height: 1 })
      renderBoth()

      firePaste(document.body, [
        { kind: 'file', type: 'image/webp', getAsFile: () => new File(['slow'], 'wrong.webp', { type: 'image/webp' }) },
      ])
      await waitFor(() => expect(heldLoads).toHaveLength(1))
      firePaste(document.body, pasted('right.png'))
      await waitFor(() => expect(slotNames().A).toBe('right.png'))
      heldLoads[0].width = 50
      heldLoads[0].height = 50
      heldLoads[0].onload?.()
      await new Promise((resolve) => setTimeout(resolve, 20))

      expect(slotNames()).toEqual({ A: 'right.png', B: 'old.png' })
    })

    it('does nothing when every slot is full and none is active', async () => {
      const full = { name: 'old.png', dataUrl: 'data:image/png;base64,old', width: 1, height: 1 }
      useImageSlotsStore.setState({ slots: { A: full, B: full } })
      renderBoth()

      firePaste(document.body, pasted('new.png'))
      await new Promise((resolve) => setTimeout(resolve, 0))

      expect(slotNames()).toEqual({ A: 'old.png', B: 'old.png' })
    })

    it('leaves text pasted into a text field alone, even when an image came with it', async () => {
      renderBoth()

      const event = firePaste(screen.getByLabelText('notes'), [
        { kind: 'string', type: 'text/plain', getAsFile: () => null },
        ...pasted('one.png'),
      ])
      await new Promise((resolve) => setTimeout(resolve, 0))

      expect(slotNames()).toEqual({ A: null, B: null })
      expect(event.defaultPrevented).toBe(false)
    })

    it('takes a screenshot pasted while its label field has the focus', async () => {
      renderBoth()
      const field = within(screen.getByTestId('slot-B-dropzone')).getByRole('textbox', { name: 'Image label' })

      firePaste(field, pasted('one.png'))

      await waitFor(() => expect(slotNames()).toEqual({ A: 'one.png', B: null }))
    })

    it('leaves a paste with no image alone', () => {
      renderBoth()

      const event = firePaste(document.body, [{ kind: 'string', type: 'text/plain', getAsFile: () => null }])

      expect(event.defaultPrevented).toBe(false)
    })
  })

  it('keeps the drop zone out of the tab order', () => {
    render(<ImageSlot slot="A" />)

    expect(screen.getByTestId('slot-A-dropzone')).not.toHaveAttribute('tabindex')
  })

  it('ignores a dropped non-image file and keeps the placeholder', async () => {
    render(<ImageSlot slot="A" />)
    const dropzone = screen.getByTestId('slot-A-dropzone')

    fireDrop(dropzone, [makeTextFile()])

    expect(await within(dropzone).findByText(/not an image/i)).toBeInTheDocument()
    expect(useImageSlotsStore.getState().slots.A).toBeNull()
  })

  it('says so when a file cannot be loaded as an image', async () => {
    render(<ImageSlot slot="A" />)
    const dropzone = screen.getByTestId('slot-A-dropzone')

    fireDrop(dropzone, [new File(['not-a-gif'], 'broken.gif', { type: 'image/gif' })])

    expect(await within(dropzone).findByText(/could not load/i)).toBeInTheDocument()
    expect(useImageSlotsStore.getState().slots.A).toBeNull()
  })

  it('shows the error and keeps the current image when a replacement is rejected', async () => {
    render(<ImageSlot slot="A" />)
    const dropzone = screen.getByTestId('slot-A-dropzone')
    fireDrop(dropzone, [makeImageFile('first.png')])
    await screen.findByRole('img', { name: /expected/i })

    fireDrop(dropzone, [makeTextFile()])

    expect(await within(dropzone).findByText(/not an image/i)).toBeInTheDocument()
    expect(useImageSlotsStore.getState().slots.A?.name).toBe('first.png')
  })

  it('clears the error once a later image loads', async () => {
    render(<ImageSlot slot="A" />)
    const dropzone = screen.getByTestId('slot-A-dropzone')
    fireDrop(dropzone, [makeTextFile()])
    await within(dropzone).findByText(/not an image/i)

    fireDrop(dropzone, [makeImageFile()])

    await screen.findByRole('img', { name: /expected/i })
    expect(within(dropzone).queryByText(/not an image/i)).not.toBeInTheDocument()
  })

  it('removes the error when the slot is cleared', async () => {
    const user = userEvent.setup()
    render(<ImageSlot slot="A" />)
    const dropzone = screen.getByTestId('slot-A-dropzone')
    fireDrop(dropzone, [makeImageFile()])
    await screen.findByRole('img', { name: /expected/i })
    fireDrop(dropzone, [makeTextFile()])
    await within(dropzone).findByRole('alert')

    await user.click(screen.getByRole('button', { name: /clear/i }))

    expect(within(dropzone).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('removes the error when a new load starts', async () => {
    render(<ImageSlot slot="A" />)
    const dropzone = screen.getByTestId('slot-A-dropzone')
    fireDrop(dropzone, [makeTextFile()])
    await within(dropzone).findByRole('alert')

    fireDrop(dropzone, [new File(['slow'], 'slow.webp', { type: 'image/webp' })])

    await waitFor(() => expect(within(dropzone).queryByRole('alert')).not.toBeInTheDocument())
    // Let the read reach the held decode, so it can't land in the next test's list.
    await waitFor(() => expect(heldLoads).toHaveLength(1))
  })

  describe('when an earlier load finishes after a later one', () => {
    async function loadSlowThenFast() {
      render(<ImageSlot slot="A" />)
      const dropzone = screen.getByTestId('slot-A-dropzone')
      fireDrop(dropzone, [new File(['slow'], 'slow.webp', { type: 'image/webp' })])
      await waitFor(() => expect(heldLoads).toHaveLength(1))
      fireDrop(dropzone, [makeImageFile('fast.png')])
      await screen.findByRole('img', { name: /expected/i })
      return dropzone
    }

    it('keeps the later image', async () => {
      await loadSlowThenFast()

      heldLoads[0].width = 50
      heldLoads[0].height = 50
      heldLoads[0].onload?.()
      await Promise.resolve()

      await waitFor(() => expect(useImageSlotsStore.getState().slots.A?.name).toBe('fast.png'))
      expect(useImageSlotsStore.getState().slots.A?.width).toBe(200)
    })

    it('shows no error for the earlier one', async () => {
      const dropzone = await loadSlowThenFast()

      heldLoads[0].onerror?.()
      await new Promise((resolve) => setTimeout(resolve, 0))

      expect(within(dropzone).queryByRole('alert')).not.toBeInTheDocument()
    })

    it('leaves a cleared slot empty', async () => {
      const user = userEvent.setup()
      render(<ImageSlot slot="A" />)
      const dropzone = screen.getByTestId('slot-A-dropzone')
      fireDrop(dropzone, [makeImageFile('first.png')])
      await screen.findByRole('img', { name: /expected/i })
      fireDrop(dropzone, [new File(['slow'], 'slow.webp', { type: 'image/webp' })])
      await waitFor(() => expect(heldLoads).toHaveLength(1))
      await user.click(screen.getByRole('button', { name: /clear/i }))

      heldLoads[0].width = 50
      heldLoads[0].height = 50
      heldLoads[0].onload?.()
      await new Promise((resolve) => setTimeout(resolve, 0))

      expect(useImageSlotsStore.getState().slots.A).toBeNull()
    })
  })

  it('takes a file handed to it from elsewhere on the page, until it is gone', async () => {
    const { unmount } = render(<ImageSlot slot="A" />)
    const transfer = (file: File) => ({ files: [file], items: [], types: ['Files'] }) as unknown as DataTransfer

    act(() => dropOnSlot('A', transfer(makeTextFile())))
    expect(screen.getByRole('alert')).toHaveTextContent('That file is not an image.')

    act(() => dropOnSlot('A', transfer(makeImageFile('panel.png'))))
    await waitFor(() => expect(useImageSlotsStore.getState().slots.A?.name).toBe('panel.png'))

    unmount()
    dropOnSlot('A', transfer(makeImageFile('late.png')))
    expect(useActiveSlotStore.getState().loading).toEqual([])
  })

  it('clears a filled slot', async () => {
    const user = userEvent.setup()
    render(<ImageSlot slot="A" />)
    const input = screen.getByLabelText(/expected/i, { selector: 'input[type="file"]' })
    await user.upload(input, makeImageFile())
    await screen.findByRole('img', { name: /expected/i })

    await user.click(screen.getByRole('button', { name: /clear/i }))

    expect(screen.queryByRole('img', { name: /expected/i })).not.toBeInTheDocument()
    expect(useImageSlotsStore.getState().slots.A).toBeNull()
  })
})

function fireDrop(element: Element, files: File[]) {
  const dataTransfer = { files } as unknown as DataTransfer
  element.dispatchEvent(
    Object.assign(new Event('drop', { bubbles: true, cancelable: true }), { dataTransfer }),
  )
}

function firePaste(
  element: Element,
  items: Array<{ kind: string; type: string; getAsFile: () => File | null }>,
) {
  const clipboardData = { items } as unknown as DataTransfer
  const event = Object.assign(new Event('paste', { bubbles: true, cancelable: true }), { clipboardData })
  element.dispatchEvent(event)
  return event
}

function firePointerDown(element: Element) {
  act(() => {
    element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  })
}
