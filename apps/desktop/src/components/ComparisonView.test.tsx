import { describe, expect, it, vi, afterEach } from 'vitest'
import { act, render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ComparisonView } from './ComparisonView'
import { Notice } from './Notice'
import { useNoticeStore } from '../store/notice'
import { useShortcutsHelpStore } from '../store/shortcutsHelp'
import { useImageSlotsStore } from '../store/imageSlots'
import { useLayoutModeStore } from '../store/layoutMode'
import { useAnnotationsStore } from '../store/annotations'
import { trackAnnotationHistory, useAnnotationHistoryStore } from '../store/annotationHistory'
import { createRect, DEFAULT_STYLE } from '../lib/annotations'
import { COPIED_FOR_MS } from '../lib/useCopied'
import { fakeDesktopApp } from '../test/fakeDesktopApp'
import Konva from 'konva'

vi.mock('./ComparisonCanvas', () => ({
  ComparisonCanvas: () => <div data-testid="canvas-stub" />,
}))

const exportMocks = vi.hoisted(() => ({
  saveComparison: vi.fn<() => Promise<string | null>>(),
  copyComparison: vi.fn<() => Promise<void>>(),
  markupLeftOut: vi.fn<() => boolean>(() => false),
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
    exportMocks.markupLeftOut.mockReset()
    useNoticeStore.setState({ notice: null })
    useShortcutsHelpStore.setState({ open: false })
  })

  function showCanvas() {
    useImageSlotsStore.getState().setSlotImage('A', sampleImage)
    useImageSlotsStore.getState().setSlotImage('B', sampleImage)
    // The messages show in the app's header.
    render(
      <>
        <Notice />
        <ComparisonView />
      </>,
    )
  }

  describe('in the desktop app', () => {
    it('says nothing when the Save dialog is cancelled', async () => {
      fakeDesktopApp()
      exportMocks.saveComparison.mockResolvedValue(null)
      exportMocks.markupLeftOut.mockReturnValue(true)
      showCanvas()

      await userEvent.click(screen.getByRole('button', { name: 'Export PNG' }))

      expect(exportMocks.saveComparison).toHaveBeenCalledTimes(1)
      expect(useNoticeStore.getState().notice).toBeNull()
    })

    it('says when the images could not be opened', async () => {
      const app = fakeDesktopApp()
      app.openImages.mockRejectedValue(new Error('too much'))
      showCanvas()

      act(() => app.choose('open'))

      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent("Couldn't open the images: too much"))
    })

    it('copies again when asked again, though the first copy is still at work', () => {
      const app = fakeDesktopApp()
      exportMocks.copyComparison.mockReturnValue(new Promise(() => {}))
      showCanvas()
      act(() => app.choose('copy'))
      act(() => app.choose('copy'))
      expect(exportMocks.copyComparison).toHaveBeenCalledTimes(2)
    })

    it.each(['export', 'copy', 'undo', 'redo'] as const)('closes the shortcuts panel to %s, so what happens shows', (command) => {
      const app = fakeDesktopApp()
      exportMocks.saveComparison.mockResolvedValue(null)
      exportMocks.copyComparison.mockReturnValue(new Promise(() => {}))
      const history = { undo: vi.spyOn(useAnnotationHistoryStore.getState(), 'undo'), redo: vi.spyOn(useAnnotationHistoryStore.getState(), 'redo') }
      showCanvas()
      act(() => useShortcutsHelpStore.setState({ open: true }))

      act(() => app.choose(command))

      expect(useShortcutsHelpStore.getState().open).toBe(false)
      const done = { export: exportMocks.saveComparison, copy: exportMocks.copyComparison, ...history }[command]
      expect(done).toHaveBeenCalledTimes(1)
      vi.restoreAllMocks()
    })

    it('exports, and opens the shortcuts, from the menu', async () => {
      const app = fakeDesktopApp()
      exportMocks.saveComparison.mockResolvedValue('a.png')
      showCanvas()

      act(() => app.choose('export'))
      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Saved a.png'))

      app.choose('shortcuts')
      expect(useShortcutsHelpStore.getState().open).toBe(true)
    })

    it('says when more images were chosen than there are slots for', async () => {
      const app = fakeDesktopApp()
      const file = { name: 'x.png', type: 'image/png', bytes: new Uint8Array([1]) }
      app.openImages.mockResolvedValue({ files: [file, file], leftOut: 3 })
      showCanvas()
      useImageSlotsStore.setState({ slots: { A: sampleImage, B: sampleImage, C: sampleImage, D: sampleImage } })

      act(() => app.choose('open'))

      await waitFor(() =>
        expect(useNoticeStore.getState().notice).toMatchObject({
          message: 'A comparison holds 4 images, so 5 of the files were left out.',
          tone: 'error',
        }),
      )
    })
  })

  it.each([
    ['Export PNG', 'Saved a.png. Markup on an empty panel was left out.'],
    ['Copy image', 'Copied the image. Markup on an empty panel was left out.'],
  ])('says when %s left markup out', async (name, message) => {
    exportMocks.saveComparison.mockResolvedValue('a.png')
    exportMocks.copyComparison.mockResolvedValue()
    exportMocks.markupLeftOut.mockReturnValue(true)
    showCanvas()

    await userEvent.click(screen.getByRole('button', { name }))

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(message))
  })

  it('pauses the canvas shortcuts while the shortcuts panel is open', () => {
    const rect = createRect('r1', { x: 0, y: 0 }, { x: 10, y: 10 }, DEFAULT_STYLE)
    useAnnotationsStore.setState({ annotations: [rect], selectedId: 'r1' })
    useShortcutsHelpStore.setState({ open: true })
    showCanvas()

    fireEvent.keyDown(window, { key: 'Delete' })

    expect(useAnnotationsStore.getState().annotations).toEqual([rect])
  })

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

  describe('the copy button', () => {
    it('says Copied once the image is on the clipboard, and not before', async () => {
      let finish = () => {}
      exportMocks.copyComparison.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)))
      showCanvas()

      await userEvent.click(screen.getByRole('button', { name: 'Copy image' }))
      expect(screen.getByRole('button', { name: 'Copy image' })).toBeInTheDocument()
      finish()

      expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument()
    })

    it('says Copied after the shortcut too', async () => {
      exportMocks.copyComparison.mockResolvedValue()
      showCanvas()

      fireEvent.keyDown(window, { key: 'c', metaKey: true, shiftKey: true })

      expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument()
    })

    it('keeps saying Copy image when the copy failed', async () => {
      exportMocks.copyComparison.mockRejectedValue(new Error('This browser cannot copy images'))
      showCanvas()

      await userEvent.click(screen.getByRole('button', { name: 'Copy image' }))
      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent("Couldn't copy the image"))

      expect(screen.getByRole('button', { name: 'Copy image' })).toBeInTheDocument()
    })

    it('stops saying Copied when a second copy fails, so it never vouches for an image that isn’t there', async () => {
      exportMocks.copyComparison.mockResolvedValueOnce()
      showCanvas()
      await userEvent.click(screen.getByRole('button', { name: 'Copy image' }))
      exportMocks.copyComparison.mockRejectedValueOnce(new Error('The image is too large'))

      await userEvent.click(await screen.findByRole('button', { name: 'Copied' }))

      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent("Couldn't copy the image"))
      expect(screen.getByRole('button', { name: 'Copy image' })).toBeInTheDocument()
    })

    it('stops saying Copied when a second copy fails after the first, still at work when it was pressed, succeeded', async () => {
      let first = () => {}
      let second = (_error: Error) => {}
      exportMocks.copyComparison
        .mockReturnValueOnce(new Promise<void>((resolve) => (first = resolve)))
        .mockReturnValueOnce(new Promise<void>((_resolve, reject) => (second = reject)))
      showCanvas()
      const button = screen.getByRole('button', { name: 'Copy image' })
      await userEvent.click(button)
      await userEvent.click(button)
      await act(async () => first())
      expect(button).toHaveAccessibleName('Copied')

      await act(async () => second(new Error('The image is too large')))

      expect(screen.getByRole('status')).toHaveTextContent("Couldn't copy the image")
      expect(button).toHaveAccessibleName('Copy image')
    })

    it('goes back to Copy image after two seconds', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      try {
        exportMocks.copyComparison.mockResolvedValue()
        showCanvas()
        await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole('button', { name: 'Copy image' }))
        await screen.findByRole('button', { name: 'Copied' })

        act(() => vi.advanceTimersByTime(COPIED_FOR_MS - 100))
        expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument()
        act(() => vi.advanceTimersByTime(200))

        expect(screen.getByRole('button', { name: 'Copy image' })).toBeInTheDocument()
      } finally {
        vi.useRealTimers()
      }
    })
  })

  it('tells the menu it is Compare, and when there is an image to export', () => {
    const app = fakeDesktopApp()
    render(<ComparisonView />)
    expect(app.setMenuState).toHaveBeenLastCalledWith({ view: 'compare', canExport: false })

    act(() => useImageSlotsStore.getState().setSlotImage('A', sampleImage))

    expect(app.setMenuState).toHaveBeenLastCalledWith({ view: 'compare', canExport: true })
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

    // The button still says Copied from the first copy.
    await userEvent.click(screen.getByRole('button', { name: 'Copied' }))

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

  it('renders nothing until a slot has an image', () => {
    render(<ComparisonView />)

    expect(screen.queryByTestId('canvas-stub')).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: /annotation tools/i })).not.toBeInTheDocument()
  })

  it('shows the canvas, the toolbar and a mode selector from the first image, in any slot', () => {
    useImageSlotsStore.getState().setSlotImage('B', sampleImage)

    render(<ComparisonView />)

    expect(screen.getByTestId('canvas-stub')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: /normalization/i })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /annotation tools/i })).toBeInTheDocument()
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
    useAnnotationsStore.setState({ annotations: [rect], selectedId: 'r1' })
    render(<ComparisonView />)

    fireEvent.keyDown(window, { key: 'Delete' })

    expect(useAnnotationsStore.getState().annotations).toEqual([rect])
  })
})
