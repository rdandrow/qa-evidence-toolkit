import type { ComponentProps } from 'react'

const FIELD = 'w-full rounded-control border border-control-line bg-raised px-2 text-ui text-ink placeholder:text-ink-muted'

/** A one-line text field, dressed like the buttons beside it. Label it with a wrapping `<label>` or `aria-label`. */
export function TextInput({ className = '', ...props }: ComponentProps<'input'>) {
  return <input type="text" {...props} className={`h-control ${FIELD} ${className}`} />
}

/** A text field for a few lines. */
export function TextArea({ className = '', rows = 3, ...props }: ComponentProps<'textarea'>) {
  return <textarea rows={rows} {...props} className={`resize-y py-1.5 ${FIELD} ${className}`} />
}
