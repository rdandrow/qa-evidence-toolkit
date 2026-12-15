import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { REPORT_FILE } from '../lib/reportExport'
import { previewSegments, type ReportPreview as Preview } from '../lib/report'

/** A file the preview can show: report.md, or a log or HAR written beside it. */
interface ShownFile {
  name: string
  text: string
}

/**
 * The report as it goes out: the redacted Markdown itself, as text, with each placeholder
 * highlighted. It's never rendered as HTML, so nothing a report holds can run in the app.
 *
 * A log or HAR is written as a file of its own beside report.md, which only links it, so each
 * gets a tab here (owner, 2026-12-14): the review lists what was found in them, and without
 * this the person couldn't see a log redacted before exporting it. Images stay links.
 */
export function ReportPreview({ preview }: { preview: Preview | Error }) {
  const files: ShownFile[] =
    preview instanceof Error
      ? []
      : [
          { name: REPORT_FILE, text: preview.markdown },
          ...preview.files.flatMap((file) => (file.kind === 'text' ? [{ name: file.name, text: file.text }] : [])),
        ]
  const [chosen, setChosen] = useState(REPORT_FILE)
  // The chosen file may have been removed since: show report.md then.
  const file = files.find((f) => f.name === chosen) ?? files[0]
  const segments = preview instanceof Error || !file ? null : previewSegments(file.text, preview.placeholders)
  const highlights = segments?.filter((segment) => segment.redacted).length ?? 0
  const tabbed = files.length > 1
  const where = tabbed && file ? ` in ${file.name}` : ''

  const id = useId()
  const tabId = (i: number) => `${id}-tab-${i}`
  const panelId = `${id}-panel`
  const tabs = useRef<(HTMLButtonElement | null)[]>([])

  function onKeyDown(event: KeyboardEvent) {
    const at = files.findIndex((f) => f === file)
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: files.length - 1 }[event.key]
    if (to === undefined) return
    event.preventDefault()
    const next = (to + files.length) % files.length
    setChosen(files[next].name)
    tabs.current[next]?.focus()
  }

  const text = (
    <pre
      data-testid="report-markdown"
      className="rounded-card border min-[1100px]:min-h-0 min-[1100px]:flex-1 min-[1100px]:overflow-auto border-line bg-raised p-3 font-mono text-note whitespace-pre-wrap break-words text-ink"
    >
      {segments?.map((segment, i) =>
        segment.redacted ? (
          <mark key={i} className="rounded-sm bg-accent px-0.5 text-on-accent">
            {segment.text}
          </mark>
        ) : (
          <span key={i}>{segment.text}</span>
        ),
      )}
    </pre>
  )

  return (
    <section aria-labelledby="report-preview-heading" className="flex flex-col gap-2 min-[1100px]:min-h-0 min-[1100px]:flex-1">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="report-preview-heading" className="text-ui font-semibold">
          Preview
        </h2>
        {segments && (
          <span className="text-note text-ink-muted">
            {/* The highlights it shows: the summary repeating the title repeats its placeholders. */}
            {highlights === 0 ? 'Nothing redacted' : `${highlights} ${highlights === 1 ? 'item' : 'items'} redacted`}
            {where}
          </span>
        )}
      </div>
      {preview instanceof Error ? (
        <p role="alert" className="text-ui text-danger">
          The preview can’t be shown: {preview.message}
        </p>
      ) : tabbed ? (
        <>
          {/* One tab stop: the arrow keys, Home and End move between the files (the ARIA tabs pattern). */}
          <div role="tablist" aria-label="Files" className="flex flex-wrap gap-1">
            {files.map((f, i) => {
              const selected = f === file
              return (
                <button
                  key={f.name}
                  ref={(button) => {
                    tabs.current[i] = button
                  }}
                  type="button"
                  role="tab"
                  id={tabId(i)}
                  aria-selected={selected}
                  aria-controls={selected ? panelId : undefined}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setChosen(f.name)}
                  onKeyDown={onKeyDown}
                  className="h-control rounded-control px-2.5 font-mono text-note text-ink not-aria-selected:hover:bg-hover aria-selected:bg-accent aria-selected:text-on-accent"
                >
                  {f.name}
                </button>
              )
            })}
          </div>
          <div
            role="tabpanel"
            id={panelId}
            aria-labelledby={tabId(files.indexOf(file))}
            className="flex flex-col min-[1100px]:min-h-0 min-[1100px]:flex-1"
          >
            {text}
          </div>
        </>
      ) : (
        text
      )}
    </section>
  )
}
