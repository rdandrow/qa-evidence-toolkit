import { describe, expect, it, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ComparisonView } from './ComparisonView'
import { useImageSlotsStore } from '../store/imageSlots'
import { useLayoutModeStore } from '../store/layoutMode'
import { useAnnotationsStore } from '../store/annotations'
import { trackAnnotationHistory, useAnnotationHistoryStore } from '../store/annotationHistory'
import { createRect, DEFAULT_STYLE } from '../lib/annotations'
import Konva from 'konva'

vi.mock('./ComparisonCanvas', () => ({
  ComparisonCanvas: () => <div data-testid="canvas-stub" />,
}))

const exportMocks = vi.hoisted(() => ({
  saveComparison: vi.fn<() => Promise<string>>(),
  copyComparison: vi.fn<() => Promise<void>>(),
}))
vi.mock('../store/comparisonExport', () => exportMocks)

const sampleImage = { name: 'shot.png', dataUrl: 'data:image/png;base64,abc', width: 100, height: 50 }

describe('ComparisonView', () => {
  afterEach(() => {
    cleanup()
    useImageSlotsStore.setState({ slots: { A: null, B: null } })
    useLayoutModeStore.setState({ mode: 'match-height' })
    useAnnotationsStore.setState({ annotations: [], selectedId: null })
    exportMocks.saveComparison.mockReset()
    exportMocks.copyComparison.mockReset()
  })

  function showCanvas() {
    useImageSlotsStore.getState().setSlotImage('A', sampleImage)
    useImageSlotsStore.getState().setSlotImage('B', sampleImage)
    render(<ComparisonView />)
  }

  it('exports from the button and says which file it saved', async () => {
    exportMocks.saveComparison.mockResolvedValue('comparison-2026-12-08-1430.png')
    showCanvas()

    await userEvent.click(screen.getByRole('button', { name: 'Export PNG' }))

    expect(exportMocks.saveComparison).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Saved comparison-2026-12-08-1430.png'))
  })

  it('copies from the button and says so', async () => {
    exportMocks.copyComparison.mockResolvedValue()
    showCanvas()

    await userEvent.click(screen.getByRole('button', { name: 'Copy image' }))

    expect(exportMocks.copyComparison).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Copied the image'))
  })

  it('says why when a copy or an export fails', async () => {
    exportMocks.copyComparison.mockRejectedValue(new Error('This browser cannot copy images'))
    exportMocks.saveComparison.mockRejectedValue(new Error('The image could not be encoded'))
    showCanvas()

    await userEvent.click(screen.getByRole('button', { name: 'Copy image' }))
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent("Couldn't copy the image: This browser cannot copy images"),
    )

    await userEvent.click(screen.getByRole('button', { name: 'Export PNG' }))
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent("Couldn't export: The image could not be encoded"),
    )
  })

  it('clears the last message when a new export or copy starts, so a repeat result is announced again', async () => {
    exportMocks.copyComparison.mockResolvedValueOnce()
    showCanvas()
    await userEvent.click(screen.getByRole('button', { name: 'Copy image' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Copied the image'))
    let finish = () => {}
    exportMocks.copyComparison.mockReturnValueOnce(new Promise<void>((resolve) => (finish = resolve)))

    await userEvent.click(screen.getByRole('button', { name: 'Copy image' }))

    expect(screen.getByRole('status')).toHaveTextContent('')
    finish()
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Copied the image'))
  })

  it('exports and copies from the keyboard', async () => {
    exportMocks.saveComparison.mockResolvedValue('comparison.png')
    exportMocks.copyComparison.mockResolvedValue()
    showCanvas()

    fireEvent.keyDown(window, { key: 's', metaKey: true })
    fireEvent.keyDown(window, { key: 'c', metaKey: true, shiftKey: true })

    expect(exportMocks.saveComparison).toHaveBeenCalledTimes(1)
    expect(exportMocks.copyComparison).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByRole('status')).not.toHaveTextContent(''))
  })

  it('renders nothing until both slots have an image', () => {
    render(<ComparisonView />)

    expect(screen.queryByTestId('canvas-stub')).not.toBeInTheDocument()

    useImageSlotsStore.getState().setSlotImage('A', sampleImage)
    expect(screen.queryByTestId('canvas-stub')).not.toBeInTheDocument()
  })

  it('shows the canvas and a mode selector once both slots are filled', () => {
    useImageSlotsStore.getState().setSlotImage('A', sampleImage)
    useImageSlotsStore.getState().setSlotImage('B', sampleImage)

    render(<ComparisonView />)

    expect(screen.getByTestId('canvas-stub')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: /normalization/i })).toBeInTheDocument()
  })

  it('undoes and redoes annotation changes from the keyboard', () => {
    useImageSlotsStore.getState().setSlotImage('A', sampleImage)
    useImageSlotsStore.getState().setSlotImage('B', sampleImage)
    useAnnotationHistoryStore.setState({ past: [], future: [] })
    const stop = trackAnnotationHistory()
    const rect = createRect('r1', { x: 0, y: 0 }, { x: 10, y: 10 }, DEFAULT_STYLE)
    render(<ComparisonView />)
    useAnnotationsStore.getState().add(rect)

    fireEvent.keyDown(window, { key: 'z', metaKey: true })
    expect(useAnnotationsStore.getState().annotations).toEqual([])

    fireEvent.keyDown(window, { key: 'z', metaKey: true, shiftKey: true })
    expect(useAnnotationsStore.getState().annotations).toEqual([rect])
    stop()
  })

  it('ignores undo and redo while a shape or handle is being dragged (the drag end would overwrite them)', () => {
    useImageSlotsStore.getState().setSlotImage('A', sampleImage)
    useImageSlotsStore.getState().setSlotImage('B', sampleImage)
    useAnnotationHistoryStore.setState({ past: [], future: [] })
    const stop = trackAnnotationHistory()
    const rect = createRect('r1', { x: 0, y: 0 }, { x: 10, y: 10 }, DEFAULT_STYLE)
    render(<ComparisonView />)
    useAnnotationsStore.getState().add(rect)
    const dragging = vi.spyOn(Konva, 'isDragging').mockReturnValue(true)

    fireEvent.keyDown(window, { key: 'z', metaKey: true })
    expect(useAnnotationsStore.getState().annotations).toEqual([rect])

    dragging.mockReturnValue(false)
    fireEvent.keyDown(window, { key: 'z', metaKey: true })
    expect(useAnnotationsStore.getState().annotations).toEqual([])

    dragging.mockReturnValue(true)
    fireEvent.keyDown(window, { key: 'z', metaKey: true, shiftKey: true })
    expect(useAnnotationsStore.getState().annotations).toEqual([])

    dragging.mockRestore()
    stop()
  })

  it('defaults the selector to match-height and updates the store on change', async () => {
    useImageSlotsStore.getState().setSlotImage('A', sampleImage)
    useImageSlotsStore.getState().setSlotImage('B', sampleImage)
    const user = userEvent.setup()

    render(<ComparisonView />)

    const select = screen.getByRole('combobox', { name: /normalization/i })
    expect(select).toHaveValue('match-height')

    await user.selectOptions(select, 'fit')

    expect(useLayoutModeStore.getState().mode).toBe('fit')
  })

  it('shows the annotation toolbar with the canvas', () => {
    useImageSlotsStore.getState().setSlotImage('A', sampleImage)
    useImageSlotsStore.getState().setSlotImage('B', sampleImage)

    render(<ComparisonView />)

    expect(screen.getByRole('group', { name: /annotation tools/i })).toBeInTheDocument()
  })

  it('deletes the selected annotation with the Delete key, and deselects with Escape', () => {
    const rect = createRect('r1', { x: 0, y: 0 }, { x: 10, y: 10 }, DEFAULT_STYLE)
    const other = createRect('r2', { x: 0, y: 0 }, { x: 10, y: 10 }, DEFAULT_STYLE)
    useImageSlotsStore.getState().setSlotImage('A', sampleImage)
    useImageSlotsStore.getState().setSlotImage('B', sampleImage)
    useAnnotationsStore.setState({ annotations: [rect, other], selectedId: 'r1' })
    render(<ComparisonView />)

    fireEvent.keyDown(window, { key: 'Delete' })
    expect(useAnnotationsStore.getState().annotations).toEqual([other])

    useAnnotationsStore.getState().select('r2')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(useAnnotationsStore.getState().selectedId).toBeNull()

    fireEvent.keyDown(window, { key: 'Delete' })
    expect(useAnnotationsStore.getState().annotations).toEqual([other])
  })

  it('ignores the Delete key while the canvas is hidden', () => {
    const rect = createRect('r1', { x: 0, y: 0 }, { x: 10, y: 10 }, DEFAULT_STYLE)
    useImageSlotsStore.getState().setSlotImage('A', sampleImage)
    useAnnotationsStore.setState({ annotations: [rect], selectedId: 'r1' })
    render(<ComparisonView />)

    fireEvent.keyDown(window, { key: 'Delete' })

    expect(useAnnotationsStore.getState().annotations).toEqual([rect])
  })

  it('hides the annotation toolbar until both slots have an image', () => {
    useImageSlotsStore.getState().setSlotImage('A', sampleImage)

    render(<ComparisonView />)

    expect(screen.queryByRole('group', { name: /annotation tools/i })).not.toBeInTheDocument()
  })
})
