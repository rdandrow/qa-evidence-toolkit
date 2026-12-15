import type { ButtonHTMLAttributes } from 'react'
import { Button } from './Button'
import { CheckIcon, CopyIcon } from './icons'

interface CopyButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** What it says while there's nothing to confirm, such as "Copy image". */
  label: string
  /** True for a moment once the clipboard took the copy (`useCopied`). */
  copied: boolean
}

/**
 * A copy button that says "Copied" on itself for a moment (owner, 2026-12-14): the header's
 * notice, which still says it for screen readers, is across the window from the button and was
 * missed. Its width doesn't change, so nothing beside it moves.
 */
export function CopyButton({ label, copied, ...props }: CopyButtonProps) {
  return (
    <Button {...props}>
      {copied ? <CheckIcon /> : <CopyIcon />}
      {/* Both labels share one cell, the hidden one keeping the width. */}
      <span className="grid">
        <span className="col-start-1 row-start-1">{copied ? 'Copied' : label}</span>
        <span aria-hidden="true" className="invisible col-start-1 row-start-1">
          {label}
        </span>
      </span>
    </Button>
  )
}
