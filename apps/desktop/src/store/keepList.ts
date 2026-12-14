import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { canSave, EMPTY_KEEP_LIST, type KeepList } from '../lib/redactionReview'

/**
 * The safe list ("Always keep" in the suite handoff, section 4): values and email domains never redacted in
 * any report, saved in the app (the browser's storage for the page; the desktop app keeps its
 * own) so it outlives a report. Plain data. Only emails, IP addresses and phone numbers go on
 * it: a credential can be kept for one report (the report store's `kept`), never saved here.
 */

export const KEEP_LIST_KEY = 'qa-evidence-toolkit.keep-list'

export interface KeepListState extends KeepList {
  /** Saves `value`, found by `ruleId`, unless that rule finds credentials. */
  keepValue: (value: string, ruleId: string) => void
  keepDomain: (domain: string) => void
  removeValue: (value: string) => void
  removeDomain: (domain: string) => void
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string' && entry.trim() !== '') : []

/** What was saved, as a list: anything else in storage (an older shape, a hand edit) is left out. */
export function readSavedList(saved: unknown): KeepList {
  if (typeof saved !== 'object' || saved === null || Array.isArray(saved)) return EMPTY_KEEP_LIST
  const { values, domains } = saved as Record<string, unknown>
  return { values: strings(values), domains: strings(domains) }
}

export const useKeepListStore = create<KeepListState>()(
  persist(
    (set) => ({
      ...EMPTY_KEEP_LIST,

      keepValue: (value, ruleId) =>
        set((state) =>
          !canSave(ruleId) || !value.trim() || state.values.includes(value)
            ? state
            : { values: [...state.values, value] },
        ),

      keepDomain: (domain) =>
        set((state) => {
          const lower = domain.trim().toLowerCase()
          return !lower || state.domains.includes(lower) ? state : { domains: [...state.domains, lower] }
        }),

      removeValue: (value) =>
        set((state) => (state.values.includes(value) ? { values: state.values.filter((v) => v !== value) } : state)),

      removeDomain: (domain) =>
        set((state) => (state.domains.includes(domain) ? { domains: state.domains.filter((d) => d !== domain) } : state)),
    }),
    {
      name: KEEP_LIST_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ values, domains }) => ({ values, domains }),
      merge: (saved, current) => ({ ...current, ...readSavedList(saved) }),
    },
  ),
)

/** The list as it is now, as plain data. */
export function savedList(): KeepList {
  const { values, domains } = useKeepListStore.getState()
  return { values, domains }
}
