import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SlotList } from './SlotList'
import { useActiveSlotStore } from '../store/activeSlot'
import { useImageSlotsStore } from '../store/imageSlots'
import { DEFAULT_LABELS, useSlotLabelsStore } from '../store/slotLabels'

/** An image that never finishes loading until a test says so. */
let heldLoads: { width: number; height: number; onload: (() => void) | null }[] = []
class HeldImage {
  width = 10
  height = 10
  onload: (() => void) | null = null
  set src(_value: string) {
    heldLoads.push(this)
  }
}

const names = () => screen.getAllByRole('group').map((group) => group.getAttribute('aria-label'))
const addButton = () => screen.getByRole('button', { name: '+ Add image' })

describe('SlotList', () => {
  beforeEach(() => {
    useImageSlotsStore.setState({ slots: { A: null, B: null } })
    useSlotLabelsStore.setState({ labels: { ...DEFAULT_LABELS } })
    useActiveSlotStore.setState({ active: null, loading: [] })
    heldLoads = []
  })

  afterEach(() => vi.unstubAllGlobals())

  it('starts with Expected and Actual, which cannot be removed', () => {
    render(<SlotList />)

    expect(names()).toEqual(['Expected', 'Actual'])
    expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument()
  })

  it('adds images up to four, with the new label ready to be typed over', async () => {
    const user = userEvent.setup()
    render(<SlotList />)

    await user.click(addButton())
    expect(names()).toEqual(['Expected', 'Actual', 'Image 3'])
    await user.keyboard('Figma')
    expect(names()).toEqual(['Expected', 'Actual', 'Figma'])

    await user.click(addButton())
    expect(names()).toEqual(['Expected', 'Actual', 'Figma', 'Image 4'])
    expect(screen.queryByRole('button', { name: '+ Add image' })).not.toBeInTheDocument()
  })

  it('removes an added image, forgets its label, and moves the focus to Add', async () => {
    const user = userEvent.setup()
    render(<SlotList />)
    await user.click(addButton())
    await user.keyboard('Figma')
    await user.click(addButton())

    await user.click(screen.getByRole('button', { name: 'Remove Figma' }))

    expect(names()).toEqual(['Expected', 'Actual', 'Image 4'])
    expect(addButton()).toHaveFocus()
    await user.click(addButton())
    expect(names()).toEqual(['Expected', 'Actual', 'Image 3', 'Image 4'])
  })

  it('adds an image from a file dropped on the button, instead of letting the browser open it', async () => {
    vi.stubGlobal('Image', HeldImage)
    render(<SlotList />)
    const file = new File(['x'], 'shot.png', { type: 'image/png' })
    const dataTransfer = { files: [file], items: [], types: ['Files'] }

    const overHandled = !fireEvent.dragOver(addButton(), { dataTransfer })
    const dropHandled = !fireEvent.drop(addButton(), { dataTransfer })

    expect([overHandled, dropHandled]).toEqual([true, true])
    expect(names()).toEqual(['Expected', 'Actual', 'Image 3'])
    await vi.waitFor(() => expect(heldLoads).toHaveLength(1))
    heldLoads[0].onload?.()
    await vi.waitFor(() => expect(useImageSlotsStore.getState().slots.C?.name).toBe('shot.png'))
  })

  it('does not leave a removed slot as the paste target or as loading', async () => {
    vi.stubGlobal('Image', HeldImage)
    const user = userEvent.setup()
    render(<SlotList />)
    await user.click(addButton())
    const file = new File(['x'], 'shot.png', { type: 'image/png' })
    fireEvent.drop(screen.getByRole('group', { name: 'Image 3' }), { dataTransfer: { files: [file], types: ['Files'] } })
    await vi.waitFor(() => expect(heldLoads).toHaveLength(1))
    expect(useActiveSlotStore.getState().loading).toEqual(['C'])

    await user.click(screen.getByRole('button', { name: 'Remove Image 3' }))
    expect(useActiveSlotStore.getState()).toMatchObject({ active: null, loading: [] })

    // The late image must not turn up in a new slot added in the same place.
    await user.click(addButton())
    heldLoads[0].onload?.()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(useImageSlotsStore.getState().slots.C).toBeNull()
  })
})
