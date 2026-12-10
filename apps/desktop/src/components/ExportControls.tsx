import { runningOnApple, withShortcut } from '../lib/shortcuts'
import { Button } from './Button'
import { CopyIcon, ExportIcon } from './icons'

interface ExportControlsProps {
  onExport: () => void
  onCopy: () => void
}

/** Export the comparison as a PNG file, or copy it as an image (⌘S and ⇧⌘C do the same). */
export function ExportControls({ onExport, onCopy }: ExportControlsProps) {
  const apple = runningOnApple()
  return (
    <div role="group" aria-label="Export" className="flex gap-2">
      <Button onClick={onCopy} title={withShortcut('Copy the image', apple)}>
        <CopyIcon />
        Copy image
      </Button>
      <Button variant="primary" onClick={onExport} title={withShortcut('Export as PNG', apple)}>
        <ExportIcon />
        Export PNG
      </Button>
    </div>
  )
}
