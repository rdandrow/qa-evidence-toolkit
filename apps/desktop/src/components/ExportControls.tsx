const buttonClass = 'rounded border border-neutral-300 px-2 py-1 text-sm'

interface ExportControlsProps {
  onExport: () => void
  onCopy: () => void
  /** What the last export or copy did, announced to assistive technology. */
  status: string
}

/** Export the comparison as a PNG file, or copy it as an image (⌘S and ⇧⌘C do the same). */
export function ExportControls({ onExport, onCopy, status }: ExportControlsProps) {
  return (
    <div className="flex items-center gap-2">
      <div role="group" aria-label="Export" className="flex gap-1">
        <button type="button" onClick={onExport} className={buttonClass}>
          Export PNG
        </button>
        <button type="button" onClick={onCopy} className={buttonClass}>
          Copy image
        </button>
      </div>
      <p role="status" className="text-sm text-neutral-700">
        {status}
      </p>
    </div>
  )
}
