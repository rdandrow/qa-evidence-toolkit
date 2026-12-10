import { create } from 'zustand'

/** How long a confirmation stays. A problem stays until it's dismissed or something else happens. */
export const NOTICE_MS = 8_000

export type NoticeTone = 'info' | 'error'

export interface NoticeState {
  /** The one message shown in the header: what the last export, copy, paste or drop did. */
  notice: { message: string; tone: NoticeTone } | null
  show: (message: string, tone: NoticeTone) => void
  clear: () => void
}

export const useNoticeStore = create<NoticeState>((set) => ({
  notice: null,
  show: (message, tone) =>
    set((state) =>
      state.notice?.message === message && state.notice.tone === tone ? state : { notice: { message, tone } },
    ),
  clear: () => set((state) => (state.notice === null ? state : { notice: null })),
}))
