import { useCallback, useEffect, useRef, useState } from 'react'

/** How long a copy button says Copied: long enough to see, short enough to copy again. */
export const COPIED_FOR_MS = 2000

/**
 * Whether something was just copied, for the button that copies it to say so on itself; the
 * function that says it was, called only once the clipboard took it; and the one that takes it
 * back, called when another copy starts and again if it fails, so the button never vouches for a
 * copy that then fails (an earlier copy, still at work, can succeed after the next one started).
 */
export function useCopied(): [copied: boolean, markCopied: () => void, clearCopied: () => void] {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // A copy can finish after its view has gone (a tab switch): nothing is marked then.
  const gone = useRef(false)
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      clearTimeout(timer.current)
    }
  }, [])

  const clearCopied = useCallback(() => {
    clearTimeout(timer.current)
    setCopied(false)
  }, [])
  const markCopied = useCallback(() => {
    if (gone.current) return
    clearTimeout(timer.current)
    setCopied(true)
    timer.current = setTimeout(() => setCopied(false), COPIED_FOR_MS)
  }, [])

  return [copied, markCopied, clearCopied]
}
