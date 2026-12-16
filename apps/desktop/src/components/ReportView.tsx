import { useDeferredValue, useMemo, type DragEvent } from 'react'
import { openImagesFromMenu } from '../lib/openImages'
import { reportPreview } from '../lib/report'
import { reportFileKind } from '../lib/reportFiles'
import { runningOnApple, withShortcut } from '../lib/shortcuts'
import { useCopied } from '../lib/useCopied'
import { useMenuCommands } from '../lib/useMenuCommands'
import { useReportKeyboard } from '../lib/useReportKeyboard'
import { useAppViewStore } from '../store/appView'
import { useImageSlotsStore } from '../store/imageSlots'
import { useKeepListStore } from '../store/keepList'
import { useReportStore } from '../store/report'
import { useShortcutsHelpStore } from '../store/shortcutsHelp'
import { addReportFiles, copyReportMarkdown, exportReport, startBlankReport } from '../store/reportActions'
import { Button } from './Button'
import { CopyButton } from './CopyButton'
import { ExportIcon } from './icons'
import { ReportForm } from './ReportForm'
import { RedactionReview } from './RedactionReview'
import { ReportPreview } from './ReportPreview'

const nothing = () => {}
const showShortcuts = () => useShortcutsHelpStore.getState().setOpen(true)
const exportFromKey = () => void exportReport()
/** The menu can be reached while the shortcuts panel is open: it closes, so what the export says shows. */
function exportFromMenu() {
  useShortcutsHelpStore.getState().setOpen(false)
  void exportReport()
}

/**
 * Before a report is started. A report from the comparison starts in Compare ("Start report" in
 * its toolbar): the annotated image is drawn from the canvas, which is only there in Compare.
 */
function ReportEmptyState() {
  const hasImage = useImageSlotsStore((state) => Object.values(state.slots).some(Boolean))
  const setView = useAppViewStore((state) => state.setView)
  return (
    <section className="m-auto flex max-w-sm flex-col items-center gap-3 p-6 text-center">
      <h2 className="text-base font-semibold">Write up what you found</h2>
      <p className="text-ui text-ink-muted">
        {hasImage
          ? 'To report your comparison with its screenshots and the annotated image, choose Start report in Compare. Or start with a blank report.'
          : 'Compare screenshots first to attach them and the annotated image, or start with a blank report.'}
      </p>
      <div className="flex gap-2">
        <Button onClick={() => void startBlankReport()}>Start a blank report</Button>
        <Button variant="primary" onClick={() => setView('compare')}>
          Go to Compare
        </Button>
      </div>
    </section>
  )
}

/** The Report module: the fields beside the live preview, and what to do with the report below. */
export function ReportView() {
  const draft = useReportStore((state) => state.draft)

  // Typing stays quick with large images attached: the preview catches up between key presses.
  // A report just started has no deferred copy yet: it's shown from the draft itself, so the
  // empty state doesn't come back for a render.
  const kept = useReportStore((state) => state.kept)
  const values = useKeepListStore((state) => state.values)
  const domains = useKeepListStore((state) => state.domains)
  const choices = useMemo(() => ({ kept, list: { values, domains } }), [kept, values, domains])
  const deferredDraft = useDeferredValue(draft) ?? draft
  const deferredChoices = useDeferredValue(choices)
  const preview = useMemo(() => {
    if (!deferredDraft) return null
    try {
      return reportPreview(deferredDraft, deferredChoices)
    } catch (error) {
      return error instanceof Error ? error : new Error(String(error))
    }
  }, [deferredDraft, deferredChoices])

  // ⌘S exports whichever tab shows (owner, 2026-12-14): from the menu bar in the desktop app,
  // whose Export is named for the tab, and from the key itself in a browser. The menu's Undo and
  // Redo reach a text field being typed in (`useMenuCommands`); its Copy is Compare's.
  const canExport = preview !== null && !(preview instanceof Error)
  const helpOpen = useShortcutsHelpStore((state) => state.open)
  useMenuCommands({
    onOpen: openImagesFromMenu,
    onExport: exportFromMenu,
    onCopy: nothing,
    onUndo: nothing,
    onRedo: nothing,
    onShortcuts: showShortcuts,
    view: 'report',
    canExport,
  })
  // The key is Report's while a report is on screen, even one that can't be exported just now.
  useReportKeyboard({ onExport: exportFromKey, enabled: draft !== null, paused: helpOpen || !canExport })
  const [copied, markCopied, clearCopied] = useCopied()
  function copyMarkdown() {
    clearCopied()
    // A failure takes back a "Copied" an earlier copy, still at work when this one started, left.
    void copyReportMarkdown().then((done) => (done ? markCopied() : clearCopied()))
  }

  if (!draft || !preview) return <ReportEmptyState />

  const items = preview instanceof Error ? [] : preview.items
  const redacted = items.filter((item) => item.state === 'redacted').length

  return (
    <div className="flex min-h-0 flex-1 flex-col" onDragOver={onDragOver} onDrop={onDrop}>
      <div className="grid min-h-0 flex-1 gap-6 overflow-auto px-6 py-4 min-[1100px]:grid-cols-2 min-[1100px]:overflow-hidden">
        {/* Positioned, so the form's hidden file inputs (`sr-only`, absolute) are placed and clipped
            inside this scrolling column: against the page, one below the window made the page scroll. */}
        <div className="relative min-[1100px]:overflow-auto min-[1100px]:pr-2">
          <ReportForm draft={draft} />
        </div>
        <div className="flex flex-col gap-4 min-[1100px]:min-h-0">
          <RedactionReview items={items} />
          <ReportPreview preview={preview} />
        </div>
      </div>
      <div className="flex shrink-0 items-center justify-end gap-3 border-t border-line bg-surface px-6 py-2">
        <span data-testid="redaction-count" className="text-note text-ink-muted">
          {items.length === 0 ? 'Nothing to redact' : `${redacted} redacted`}
          {items.length > redacted && `, ${items.length - redacted} kept`}
        </span>
        <CopyButton
          label="Copy Markdown"
          copied={copied}
          disabled={!canExport}
          onClick={copyMarkdown}
        />
        <Button
          variant="primary"
          disabled={!canExport}
          title={withShortcut('Export the report', runningOnApple(), 'Export report.md and its attachments')}
          onClick={() => void exportReport()}
        >
          <ExportIcon />
          Export
        </Button>
      </div>
    </div>
  )
}

function onDragOver(event: DragEvent) {
  if (event.dataTransfer.types.includes('Files')) event.preventDefault()
}

/**
 * Files dropped anywhere on the report go to it: each log or HAR is added, and anything else is
 * told why it wasn't. A drop of screenshots alone is left to the page's stray intake, which says
 * they go in Compare.
 */
function onDrop(event: DragEvent) {
  const files = [...event.dataTransfer.files]
  if (files.length === 0 || files.every((file) => reportFileKind(file) === 'image')) return
  event.preventDefault()
  void addReportFiles(files)
}
