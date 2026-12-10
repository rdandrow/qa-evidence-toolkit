import Konva from 'konva'
import { useState } from 'react'
import { flushSync } from 'react-dom'
import { useImageSlotsStore } from '../store/imageSlots'
import { useLayoutModeStore } from '../store/layoutMode'
import type { NormalizationMode } from '../lib/layout'
import { NORMALIZATION_MODES } from '../lib/normalizationModes'
import { ComparisonCanvas } from './ComparisonCanvas'
import { AnnotationToolbar } from './AnnotationToolbar'
import { EmptyState } from './EmptyState'
import { Select } from './Select'
import { useAnnotationsStore } from '../store/annotations'
import { useAnnotationHistoryStore } from '../store/annotationHistory'
import { desktopApp } from '../lib/desktopApp'
import { openIntoSlots } from '../lib/openImages'
import { SLOT_IDS } from '../lib/slots'
import { useAnnotationKeyboard } from '../lib/useAnnotationKeyboard'
import { useMenuCommands } from '../lib/useMenuCommands'
import { copyComparison, markupLeftOut, saveComparison } from '../store/comparisonExport'
import { useNoticeStore } from '../store/notice'
import { useShortcutsHelpStore } from '../store/shortcutsHelp'
import { ExportControls } from './ExportControls'

function deleteSelected() {
  const { selectedId, remove } = useAnnotationsStore.getState()
  if (selectedId) remove(selectedId)
}

function deselect() {
  useAnnotationsStore.getState().select(null)
}

// Not mid-drag (a shape or a resize handle): the drag's end would write its position over
// the undone state and clear what could be redone.
function undo() {
  if (!Konva.isDragging()) useAnnotationHistoryStore.getState().undo()
}

function redo() {
  if (!Konva.isDragging()) useAnnotationHistoryStore.getState().redo()
}

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** Says in the header what an export or a copy did: nothing, when `done` gives null. */
function report<T>(output: Promise<T>, done: (result: T) => string | null, failed: string): Promise<void> {
  const { show, clear } = useNoticeStore.getState()
  clear()
  // Asked now and not when it's done: the image is already drawn, and markup can change.
  const leftOut = markupLeftOut() ? '. Markup on an empty panel was left out.' : ''
  return output.then(
    (result) => {
      const message = done(result)
      if (message !== null) show(`${message}${leftOut}`, 'info')
    },
    (error: unknown) => show(`${failed}: ${reason(error)}`, 'error'),
  )
}

/** Asks for image files (desktop app) and puts them in the slots. */
async function openImages() {
  const opened = await desktopApp()?.openImages(SLOT_IDS.length)
  if (!opened || opened.files.length === 0) return
  const files = opened.files.map(({ name, type, bytes }) => new File([bytes], name, { type }))
  const { show, clear } = useNoticeStore.getState()
  clear()
  const left = opened.leftOut + files.length - openIntoSlots(files, flushSync)
  if (left > 0) {
    const were = left === 1 ? 'was' : 'were'
    show(`A comparison holds ${SLOT_IDS.length} images, so ${left} of the files ${were} left out.`, 'error')
  }
}

function openFromMenu() {
  openImages().catch((error: unknown) =>
    useNoticeStore.getState().show(`Couldn't open the images: ${reason(error)}`, 'error'),
  )
}

const showShortcuts = () => useShortcutsHelpStore.getState().setOpen(true)

/**
 * Ignores calls while one is still at work. A key held down in the desktop app's menu repeats,
 * and each export or copy draws the whole comparison.
 */
function oneAtATime(work: () => Promise<void>): () => void {
  let busy = false
  return () => {
    if (busy) return
    busy = true
    void work().finally(() => (busy = false))
  }
}

export function ComparisonView() {
  const hasImage = useImageSlotsStore((state) => Object.values(state.slots).some(Boolean))
  const mode = useLayoutModeStore((state) => state.mode)
  const setMode = useLayoutModeStore((state) => state.setMode)
  const helpOpen = useShortcutsHelpStore((state) => state.open)

  // Made once, so the keyboard listener isn't re-added on every render.
  // Each clears the last message first, so the same result twice is announced twice.
  const [exportImage] = useState(() =>
    oneAtATime(() => report(saveComparison(), (name) => name && `Saved ${name}`, "Couldn't export")),
  )
  const [copyImage] = useState(() =>
    oneAtATime(() => report(copyComparison(), () => 'Copied the image', "Couldn't copy the image")),
  )

  useAnnotationKeyboard({
    onDelete: deleteSelected,
    onDeselect: deselect,
    onUndo: undo,
    onRedo: redo,
    onExport: exportImage,
    onCopy: copyImage,
    enabled: hasImage,
    paused: helpOpen,
  })

  useMenuCommands({
    onOpen: openFromMenu,
    onExport: exportImage,
    onCopy: copyImage,
    onUndo: undo,
    onRedo: redo,
    onShortcuts: showShortcuts,
    hasImage,
    paused: helpOpen,
  })

  if (!hasImage) return <EmptyState />

  return (
    <section className="flex w-full flex-col">
      <AnnotationToolbar>
        <label className="flex items-center gap-2">
          Normalization
          <Select value={mode} onChange={(event) => setMode(event.target.value as NormalizationMode)}>
            {NORMALIZATION_MODES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </label>
        <ExportControls onExport={exportImage} onCopy={copyImage} />
      </AnnotationToolbar>
      <div className="px-6 py-4">
        <ComparisonCanvas />
      </div>
    </section>
  )
}
