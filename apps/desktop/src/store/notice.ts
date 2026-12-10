import { create } from 'zustand'

/** How long a confirmation stays. A problem stays until it's dismissed or something else happens. */
export const NOTICE_MS = 8_000

export type NoticeTone = 'info' | 'error'

export interface NoticeState {
  /** The one message shown in the header: what the last export, copy, paste or drop did. */
  notice: { message: string; tone: NoticeTone; id: number } | null
  /** The same message again is a new notice (a new `id`), so it's announced again. */
  show: (message: string, tone: NoticeTone) => void
  clear: () => void
  /** Clears a problem, but leaves a confirmation to go by itself. */
  clearProblem: () => void
}

export const useNoticeStore = create<NoticeState>((set) => ({
  notice: null,
  show: (message, tone) =>
    set((state) => ({ notice: { message, tone, id: (state.notice?.id ?? 0) + 1 } })),
  clear: () => set((state) => (state.notice === null ? state : { notice: null })),
  clearProblem: () => set((state) => (state.notice?.tone === 'error' ? { notice: null } : state)),
}))
