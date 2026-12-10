import { useEffect, useRef } from 'react'
import { Button } from './Button'
import { CloseIcon } from './icons'
import { NOTICE_MS, useNoticeStore } from '../store/notice'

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

  // The button goes with the message, so the focus moves beside it and not to the page's top.
  function dismiss() {
    clear()
    status.current?.focus()
  }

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
      {notice?.tone === 'error' && (
        <Button variant="quiet" icon aria-label="Dismiss message" onClick={dismiss}>
          <CloseIcon />
        </Button>
      )}
    </div>
  )
}
