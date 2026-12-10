import type { ComponentProps } from 'react'

const VARIANTS = {
  /** A toolbar control: no frame until it's pointed at, filled while it's on. */
  quiet:
    'text-ink hover:bg-hover aria-pressed:bg-accent aria-pressed:text-white aria-expanded:bg-accent aria-expanded:text-white',
  /** An action beside others. */
  plain: 'border border-control-line bg-raised text-ink hover:bg-surface',
  /** The one action a group leads to. */
  primary: 'bg-accent text-white hover:brightness-110',
  /** An action inside text or a card. */
  link: 'text-accent-ink underline-offset-2 hover:underline',
}

interface ButtonProps extends ComponentProps<'button'> {
  variant?: keyof typeof VARIANTS
  /** Square, for an icon alone: give it an `aria-label`, which is also its tooltip unless it has a `title`. */
  icon?: boolean
}

export function Button({ variant = 'plain', icon = false, className = '', ...props }: ButtonProps) {
  const size = variant === 'link' ? 'text-note' : `h-control text-ui ${icon ? 'w-control' : 'px-2.5'}`
  return (
    <button
      type="button"
      title={icon ? props['aria-label'] : undefined}
      {...props}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-control disabled:pointer-events-none disabled:opacity-40 aria-disabled:opacity-40 aria-disabled:hover:bg-transparent ${size} ${VARIANTS[variant]} ${className}`}
    />
  )
}
