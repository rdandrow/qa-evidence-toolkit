import { ENVIRONMENT_FIELDS, type Attachment, type Environment, type Finding, type Severity } from '@qa-evidence-toolkit/core'
import { create } from 'zustand'
import { samePlainData } from '../lib/history'
import { blankReport, withComparison } from '../lib/report'

/** The fields a person writes in, as one change. */
export type ReportEdit = Partial<Pick<Finding, 'title' | 'summary' | 'expected' | 'actual' | 'notes'>> & {
  /** `undefined` takes the severity away. */
  severity?: Severity | undefined
}

export interface ReportState {
  /** The report being written, or null before one is started. Plain data, as the model is. */
  draft: Finding | null
  /**
   * The draft as it last went out (copied or exported), or as it was started: closing the app
   * asks first while the draft differs from it.
   */
  sent: Finding | null
  /**
   * The values kept unredacted in this report (the redaction review's Keep), kept everywhere in
   * it. Plain strings; the saved "Always keep" list is its own store (`keepList`).
   */
  kept: string[]
  /** `kept` as it was when the report last went out. */
  sentKept: string[]
  /** Records that `draft` went out, with `kept` kept in it. */
  markSent: (draft: Finding | null, kept: string[]) => void
  /** Keeps `value` unredacted in this report, or redacts it again. */
  setKept: (value: string, keep: boolean) => void
  /** Starts a report from a comparison, or brings the comparison into the one already started. */
  start: (comparison: Finding) => void
  startBlank: (id: string, now: Date) => void
  update: (edit: ReportEdit) => void
  /** An empty value takes the field away. */
  setEnvironment: (field: keyof Environment, value: string) => void
  /** Sets each environment field this machine tells (`detected`), over what was typed; leaves the rest. */
  setFromMachine: (detected: Environment) => void
  addStep: () => void
  setStep: (index: number, text: string) => void
  removeStep: (index: number) => void
  addAttachment: (attachment: Attachment) => void
  removeAttachment: (index: number) => void
  discard: () => void
}

/** Whether two lists of kept values hold the same values, in any order. */
export const sameValues = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((value) => b.includes(value))

/** Applies `change` to the draft; nothing happens without one, or when it returns the draft itself. */
type Change = (draft: Finding) => Finding

export const useReportStore = create<ReportState>((set) => {
  const change = (apply: Change) =>
    set((state) => {
      if (!state.draft) return state
      const draft = apply(state.draft)
      return draft === state.draft ? state : { draft }
    })

  return {
    draft: null,
    sent: null,
    kept: [],
    sentKept: [],

    markSent: (draft, kept) =>
      set((state) =>
        state.sent === draft && sameValues(state.sentKept, kept) ? state : { sent: draft, sentKept: kept },
      ),

    setKept: (value, keep) =>
      set((state) => {
        if (!state.draft || state.kept.includes(value) === keep) return state
        return { kept: keep ? [...state.kept, value] : state.kept.filter((v) => v !== value) }
      }),

    // A new report is nothing to lose yet; bringing a comparison into one already started
    // changes only images, which Compare's own check covers.
    start: (comparison) =>
      set((state) => {
        if (!state.draft) return { draft: comparison, sent: comparison, kept: [], sentKept: [] }
        const draft = withComparison(state.draft, comparison)
        // By content, as the close check compares: an edit undone by hand isn't unsent work.
        return { draft, sent: samePlainData(state.sent, state.draft) ? draft : state.sent }
      }),

    startBlank: (id, now) => {
      const draft = blankReport(id, now)
      set({ draft, sent: draft, kept: [], sentKept: [] })
    },

    update: (edit) =>
      change((draft) => {
        const changed = (Object.keys(edit) as (keyof ReportEdit)[]).filter((key) => draft[key] !== edit[key])
        if (changed.length === 0) return draft
        const next: Finding = { ...draft, ...edit }
        if (next.severity === undefined) delete next.severity
        return next
      }),

    setEnvironment: (field, value) =>
      change((draft) => {
        if ((draft.environment[field] ?? '') === value) return draft
        const environment = { ...draft.environment, [field]: value }
        if (value === '') delete environment[field]
        return { ...draft, environment }
      }),

    setFromMachine: (detected) =>
      change((draft) => {
        const told = ENVIRONMENT_FIELDS.filter((field) => detected[field]?.trim())
        if (told.every((field) => draft.environment[field] === detected[field])) return draft
        const environment = { ...draft.environment }
        for (const field of told) environment[field] = detected[field]
        return { ...draft, environment }
      }),

    addStep: () => change((draft) => ({ ...draft, steps: [...draft.steps, ''] })),

    setStep: (index, text) =>
      change((draft) =>
        index >= draft.steps.length || draft.steps[index] === text
          ? draft
          : { ...draft, steps: draft.steps.with(index, text) },
      ),

    removeStep: (index) =>
      change((draft) =>
        index >= draft.steps.length ? draft : { ...draft, steps: draft.steps.filter((_, i) => i !== index) },
      ),

    addAttachment: (attachment) => change((draft) => ({ ...draft, attachments: [...draft.attachments, attachment] })),

    removeAttachment: (index) =>
      change((draft) =>
        index >= draft.attachments.length
          ? draft
          : { ...draft, attachments: draft.attachments.filter((_, i) => i !== index) },
      ),

    discard: () => set((state) => (state.draft === null ? state : { draft: null, sent: null, kept: [], sentKept: [] })),
  }
})
