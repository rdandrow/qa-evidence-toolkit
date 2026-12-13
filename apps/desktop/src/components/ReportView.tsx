import { useDeferredValue, useMemo } from 'react'
import { openImagesFromMenu } from '../lib/openImages'
import { reportPreview } from '../lib/report'
import { useMenuCommands } from '../lib/useMenuCommands'
import { useAppViewStore } from '../store/appView'
import { useImageSlotsStore } from '../store/imageSlots'
import { useReportStore } from '../store/report'
import { useShortcutsHelpStore } from '../store/shortcutsHelp'
import { copyReportMarkdown, startBlankReport } from '../store/reportActions'
import { Button } from './Button'
import { CopyIcon } from './icons'
import { ReportForm } from './ReportForm'
import { ReportPreview } from './ReportPreview'

const nothing = () => {}
const showShortcuts = () => useShortcutsHelpStore.getState().setOpen(true)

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

  // The menu bar's commands while Report shows. Its Undo and Redo reach a text field being
  // typed in (`useMenuCommands`); Export and Copy are Compare's, and are off here.
  useMenuCommands({
    onOpen: openImagesFromMenu,
    onExport: nothing,
    onCopy: nothing,
    onUndo: nothing,
    onRedo: nothing,
    onShortcuts: showShortcuts,
    hasImage: false,
  })

  // Typing stays quick with large images attached: the preview catches up between key presses.
  // A report just started has no deferred copy yet: it's shown from the draft itself, so the
  // empty state doesn't come back for a render.
  const deferred = useDeferredValue(draft) ?? draft
  const preview = useMemo(() => {
    if (!deferred) return null
    try {
      return reportPreview(deferred)
    } catch (error) {
      return error instanceof Error ? error : new Error(String(error))
    }
  }, [deferred])

  if (!draft || !preview) return <ReportEmptyState />

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid min-h-0 flex-1 gap-6 overflow-auto px-6 py-4 min-[1100px]:grid-cols-2 min-[1100px]:overflow-hidden">
        <div className="min-[1100px]:overflow-auto min-[1100px]:pr-2">
          <ReportForm draft={draft} />
        </div>
        <ReportPreview preview={preview} />
      </div>
      <div className="flex shrink-0 items-center justify-end gap-2 border-t border-line bg-surface px-6 py-2">
        <Button
          variant="primary"
          disabled={preview instanceof Error}
          onClick={() => void copyReportMarkdown()}
        >
          <CopyIcon />
          Copy Markdown
        </Button>
      </div>
    </div>
  )
}
