import Konva from 'konva'
import { useCallback } from 'react'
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
import { openImagesFromMenu } from '../lib/openImages'
import { useAnnotationKeyboard } from '../lib/useAnnotationKeyboard'
import { useCopied } from '../lib/useCopied'
import { useMenuCommands } from '../lib/useMenuCommands'
import { copyComparison, markupLeftOut, saveComparison } from '../store/comparisonExport'
import { useNoticeStore } from '../store/notice'
import { useShortcutsHelpStore } from '../store/shortcutsHelp'
import { ExportControls } from './ExportControls'
import { StartReportButton } from './StartReportButton'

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
function report<T>(output: Promise<T>, done: (result: T) => string | null, failed: string) {
  const { show, clear } = useNoticeStore.getState()
  clear()
  // Asked now and not when it's done: the image is already drawn, and markup can change.
  const leftOut = markupLeftOut() ? '. Markup on an empty panel was left out.' : ''
  output.then(
    (result) => {
      const message = done(result)
      if (message !== null) show(`${message}${leftOut}`, 'info')
    },
    (error: unknown) => show(`${failed}: ${reason(error)}`, 'error'),
  )
}

const showShortcuts = () => useShortcutsHelpStore.getState().setOpen(true)

/**
 * A canvas command from the menu bar, which can be reached while the shortcuts panel covers part
 * of the canvas: the panel closes first, as it does for a press in the page.
 */
function fromMenu(act: () => void): () => void {
  return () => {
    useShortcutsHelpStore.getState().setOpen(false)
    act()
  }
}

export function ComparisonView() {
  const hasImage = useImageSlotsStore((state) => Object.values(state.slots).some(Boolean))
  const mode = useLayoutModeStore((state) => state.mode)
  const setMode = useLayoutModeStore((state) => state.setMode)
  const helpOpen = useShortcutsHelpStore((state) => state.open)

  // Stable, so the keyboard listener isn't re-added on every render.
  // Each clears the last message first, so the same result twice is announced twice.
  const exportImage = useCallback(() => {
    report(saveComparison(), (name) => name && `Saved ${name}`, "Couldn't export")
  }, [])
  const [copied, markCopied, clearCopied] = useCopied()
  const copyImage = useCallback(() => {
    clearCopied()
    const copying = copyComparison()
    report(copying, () => 'Copied the image', "Couldn't copy the image")
    // The button says so too, whichever of it, the key and the menu asked. A failure is `report`'s
    // to say, and takes back a "Copied" an earlier copy, still at work when this one started, left.
    copying.then(markCopied, clearCopied)
  }, [markCopied, clearCopied])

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
    onOpen: openImagesFromMenu,
    onExport: fromMenu(exportImage),
    onCopy: fromMenu(copyImage),
    onUndo: fromMenu(undo),
    onRedo: fromMenu(redo),
    onShortcuts: showShortcuts,
    view: 'compare',
    canExport: hasImage,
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
        <StartReportButton />
        <ExportControls onExport={exportImage} onCopy={copyImage} copied={copied} />
      </AnnotationToolbar>
      <div className="px-6 py-4">
        <ComparisonCanvas />
      </div>
    </section>
  )
}
