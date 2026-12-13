import { previewSegments, type ReportPreview as Preview } from '../lib/report'

/**
 * The report as it goes out: the redacted Markdown itself, as text, with each placeholder
 * highlighted. It's never rendered as HTML, so nothing a report holds can run in the app.
 */
export function ReportPreview({ preview }: { preview: Preview | Error }) {
  const segments = preview instanceof Error ? null : previewSegments(preview.markdown, preview.placeholders)
  const highlights = segments?.filter((segment) => segment.redacted).length ?? 0
  return (
    <section aria-labelledby="report-preview-heading" className="flex flex-col gap-2 min-[1100px]:min-h-0">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="report-preview-heading" className="text-ui font-semibold">
          Preview
        </h2>
        {segments && (
          <span className="text-note text-ink-muted">
            {/* The highlights it shows: the summary repeating the title repeats its placeholders. */}
            {highlights === 0 ? 'Nothing redacted' : `${highlights} ${highlights === 1 ? 'item' : 'items'} redacted`}
          </span>
        )}
      </div>
      {preview instanceof Error ? (
        <p role="alert" className="text-ui text-danger">
          The preview can’t be shown: {preview.message}
        </p>
      ) : (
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
      )}
    </section>
  )
}
