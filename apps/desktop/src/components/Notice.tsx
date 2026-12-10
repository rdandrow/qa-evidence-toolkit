import { useEffect } from 'react'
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

  useEffect(() => {
    if (notice?.tone !== 'info') return
    const timer = setTimeout(clear, NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice, clear])

  return (
    <div className="flex min-w-0 flex-1 items-center justify-center gap-1 text-ui">
      <p
        role="status"
        title={notice?.message}
        className={`truncate ${notice?.tone === 'error' ? 'font-medium text-danger' : 'text-ink-muted'}`}
      >
        {notice?.message}
      </p>
      {notice?.tone === 'error' && (
        <Button variant="quiet" icon aria-label="Dismiss message" onClick={clear}>
          <CloseIcon />
        </Button>
      )}
    </div>
  )
}
