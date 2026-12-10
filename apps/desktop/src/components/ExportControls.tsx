const buttonClass = 'rounded border border-neutral-300 px-2 py-1 text-sm'

interface ExportControlsProps {
  onExport: () => void
  onCopy: () => void
}

/** Export the comparison as a PNG file, or copy it as an image (⌘S and ⇧⌘C do the same). */
export function ExportControls({ onExport, onCopy }: ExportControlsProps) {
  return (
    <div role="group" aria-label="Export" className="flex gap-1">
      <button type="button" onClick={onExport} className={buttonClass}>
        Export PNG
      </button>
      <button type="button" onClick={onCopy} className={buttonClass}>
        Copy image
      </button>
    </div>
  )
}
