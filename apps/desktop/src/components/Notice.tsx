import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { NOTICE_MS, useNoticeStore } from '../store/notice'
import { Button } from './Button'
import { CloseIcon } from './icons'

/**
 * The app's one message line. It sits in the header, so a message never moves or covers the
 * canvas. The live region is always there: one added together with its text isn't announced.
 */
export function Notice() {
  const notice = useNoticeStore((state) => state.notice)
  const clear = useNoticeStore((state) => state.clear)
  const status = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (notice?.tone !== 'info') return
    const timer = setTimeout(clear, NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice, clear])

  return (
    <div className="flex min-w-0 flex-1 items-center justify-center gap-1 text-ui">
      <p
        ref={status}
        role="status"
        tabIndex={-1}
        title={notice?.message}
        className={`line-clamp-2 outline-none ${notice?.tone === 'error' ? 'font-medium text-danger' : 'text-ink-muted'}`}
      >
        {/* Keyed, so a repeated message is new text in the live region. */}
        {notice && <span key={notice.id}>{notice.message}</span>}
      </p>
      {notice?.tone === 'error' && <DismissButton onDismiss={clear} focusAfter={status} />}
    </div>
  )
}

/**
 * Goes with its message, whether it was pressed or the message went by itself. If it had the
 * focus, that moves to `focusAfter`, beside it, and not to the top of the page.
 */
function DismissButton({ onDismiss, focusAfter }: { onDismiss: () => void; focusAfter: RefObject<HTMLElement | null> }) {
  const ref = useRef<HTMLButtonElement>(null)

  // A layout effect's cleanup runs while the button is still on the page, focus and all.
  useLayoutEffect(() => {
    const button = ref.current
    const next = focusAfter.current
    return () => {
      if (document.activeElement === button) next?.focus()
    }
  }, [focusAfter])

  return (
    <Button ref={ref} variant="quiet" icon aria-label="Dismiss message" onClick={onDismiss}>
      <CloseIcon />
    </Button>
  )
}
