import { runningOnApple } from '../lib/shortcuts'
import { ImageIcon } from './icons'

/** Where the canvas will be, until the first image is in. */
export function EmptyState() {
  return (
    <section className="m-auto flex max-w-sm flex-col items-center gap-2 p-6 text-center">
      <span className="text-ink-muted [&_svg]:size-10 [&_svg]:stroke-1">
        <ImageIcon />
      </span>
      <h2 className="text-base font-semibold">Compare screenshots side by side</h2>
      <p className="text-ui text-ink-muted">
        Paste a screenshot with {runningOnApple() ? '⌘V' : 'Ctrl+V'}, or drop or choose a file in a slot above. You can
        start marking up as soon as the first one is in.
      </p>
    </section>
  )
}
