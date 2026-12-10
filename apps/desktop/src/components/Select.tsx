import type { ComponentProps } from 'react'

/** A native select, dressed like the buttons beside it. Label it with a wrapping `<label>`. */
export function Select({ className = '', ...props }: ComponentProps<'select'>) {
  return (
    <select
      {...props}
      className={`h-control rounded-control border border-control-line bg-raised px-1.5 text-ui text-ink disabled:opacity-40 ${className}`}
    />
  )
}
