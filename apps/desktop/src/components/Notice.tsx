import { useEffect } from 'react'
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
    <div className="flex min-w-0 flex-1 items-center justify-center gap-1 text-sm">
      <p role="status" title={notice?.message} className={`truncate ${notice?.tone === 'error' ? 'text-red-700' : 'text-neutral-700'}`}>
        {notice?.message}
      </p>
      {notice?.tone === 'error' && (
        <button type="button" aria-label="Dismiss message" onClick={clear} className="px-1">
          ✕
        </button>
      )}
    </div>
  )
}
