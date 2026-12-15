import { runningOnApple, withShortcut } from '../lib/shortcuts'
import { Button } from './Button'
import { CopyButton } from './CopyButton'
import { ExportIcon } from './icons'

interface ExportControlsProps {
  onExport: () => void
  onCopy: () => void
  /** True for a moment once the image is on the clipboard, by the button or the shortcut. */
  copied: boolean
}

/** Export the comparison as a PNG file, or copy it as an image (⌘S and ⇧⌘C do the same). */
export function ExportControls({ onExport, onCopy, copied }: ExportControlsProps) {
  const apple = runningOnApple()
  return (
    <div role="group" aria-label="Export" className="flex gap-2">
      <CopyButton label="Copy image" copied={copied} onClick={onCopy} title={withShortcut('Copy the image', apple)} />
      <Button variant="primary" onClick={onExport} title={withShortcut('Export as PNG', apple)}>
        <ExportIcon />
        Export PNG
      </Button>
    </div>
  )
}
