import type { ComponentProps } from 'react'

const VARIANTS = {
  /** A toolbar control: no frame until it's pointed at, filled while it's on. */
  quiet:
    'h-control rounded-control text-ui text-ink not-disabled:not-aria-disabled:not-aria-pressed:not-aria-expanded:hover:bg-hover aria-pressed:bg-accent aria-pressed:text-on-accent aria-expanded:bg-accent aria-expanded:text-on-accent',
  /** An action beside others. */
  plain: 'h-control rounded-control border border-control-line bg-raised text-ui text-ink hover:bg-surface',
  /** The one action a group leads to. */
  primary: 'h-control rounded-control bg-accent text-ui text-on-accent hover:brightness-110',
  /** An action inside text or a card. */
  link: 'rounded-control text-note text-accent-ink underline-offset-2 hover:underline',
  /** A place for something to go: as tall as a slot's card, beside them. */
  tile: 'min-h-24 rounded-card border border-dashed border-control-line text-ui text-ink-muted hover:bg-hover hover:text-ink',
}

interface ButtonProps extends ComponentProps<'button'> {
  variant?: keyof typeof VARIANTS
  /** Square, for an icon alone: give it an `aria-label`, which is also its tooltip unless it has a `title`. */
  icon?: boolean
}

export function Button({ variant = 'plain', icon = false, className = '', ...props }: ButtonProps) {
  const width = icon ? 'w-control' : variant === 'link' ? '' : 'px-2.5'
  return (
    <button
      type="button"
      title={icon ? props['aria-label'] : undefined}
      {...props}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 disabled:opacity-40 aria-disabled:opacity-40 ${width} ${VARIANTS[variant]} ${className}`}
    />
  )
}
