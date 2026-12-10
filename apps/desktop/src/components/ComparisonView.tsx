import Konva from 'konva'
import { useCallback } from 'react'
import { useImageSlotsStore } from '../store/imageSlots'
import { useLayoutModeStore } from '../store/layoutMode'
import type { NormalizationMode } from '../lib/layout'
import { ComparisonCanvas } from './ComparisonCanvas'
import { AnnotationToolbar } from './AnnotationToolbar'
import { useAnnotationsStore } from '../store/annotations'
import { useAnnotationHistoryStore } from '../store/annotationHistory'
import { useAnnotationKeyboard } from '../lib/useAnnotationKeyboard'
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

/** Says in the header what an export or a copy did. */
function report<T>(output: Promise<T>, done: (result: T) => string, failed: string) {
  const { show, clear } = useNoticeStore.getState()
  clear()
  // Asked now and not when it's done: the image is already drawn, and markup can change.
  const leftOut = markupLeftOut() ? '. Markup on an empty panel was left out.' : ''
  output.then(
    (result) => show(`${done(result)}${leftOut}`, 'info'),
    (error: unknown) => show(`${failed}: ${reason(error)}`, 'error'),
  )
}

const MODE_OPTIONS: { value: NormalizationMode; label: string }[] = [
  { value: 'match-height', label: 'Match height' },
  { value: 'match-width', label: 'Match width' },
  { value: 'fit', label: 'Fit (letterbox)' },
  { value: 'stretch', label: 'Stretch' },
]

export function ComparisonView() {
  const hasImage = useImageSlotsStore((state) => Object.values(state.slots).some(Boolean))
  const mode = useLayoutModeStore((state) => state.mode)
  const setMode = useLayoutModeStore((state) => state.setMode)
  const helpOpen = useShortcutsHelpStore((state) => state.open)

  // Stable, so the keyboard listener isn't re-added on every render.
  // Each clears the last message first, so the same result twice is announced twice.
  const exportImage = useCallback(() => {
    report(saveComparison(), (name) => `Saved ${name}`, "Couldn't export")
  }, [])
  const copyImage = useCallback(() => {
    report(copyComparison(), () => 'Copied the image', "Couldn't copy the image")
  }, [])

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

  if (!hasImage) return null

  return (
    <section className="flex w-full flex-col items-center gap-3">
      <label className="flex items-center gap-2 text-sm text-neutral-700">
        Normalization
        <select
          value={mode}
          onChange={(event) => setMode(event.target.value as NormalizationMode)}
          className="rounded border border-neutral-300 bg-white px-2 py-1 text-sm"
        >
          {MODE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <AnnotationToolbar>
        <ExportControls onExport={exportImage} onCopy={copyImage} />
      </AnnotationToolbar>
      <ComparisonCanvas />
    </section>
  )
}
