import { useCallback, useEffect, useRef, useState } from 'react'

/** How long a copy button says Copied: long enough to see, short enough to copy again. */
export const COPIED_FOR_MS = 2000

/**
 * Whether something was just copied, for the button that copies it to say so on itself, and the
 * function that says it was. Call that only once the clipboard took it.
 */
export function useCopied(): [copied: boolean, markCopied: () => void] {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const markCopied = useCallback(() => {
    clearTimeout(timer.current)
    setCopied(true)
    timer.current = setTimeout(() => setCopied(false), COPIED_FOR_MS)
  }, [])

  return [copied, markCopied]
}
