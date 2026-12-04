/**
 * Undo/redo history over plain, immutable snapshots. The current state lives elsewhere (a
 * store); this holds the states before it (`past`, oldest first) and after it (`future`,
 * nearest first).
 */
export interface History<T> {
  past: T[]
  future: T[]
}

export const EMPTY_HISTORY: History<never> = { past: [], future: [] }

/** Steps kept to undo; the oldest is dropped past this. */
export const HISTORY_LIMIT = 100

/** Saves `left`, the state just replaced by a new change. Anything to redo is discarded. */
export function record<T>(history: History<T>, left: T, limit = HISTORY_LIMIT): History<T> {
  return { past: [...history.past, left].slice(-limit), future: [] }
}

export interface Step<T> {
  history: History<T>
  /** The state to restore. */
  present: T
}

/** Steps back from `present`, or returns null with nothing to undo. */
export function undo<T>(history: History<T>, present: T): Step<T> | null {
  if (history.past.length === 0) return null
  return {
    history: { past: history.past.slice(0, -1), future: [present, ...history.future] },
    present: history.past[history.past.length - 1],
  }
}

/** Steps forward from `present`, or returns null with nothing to redo. */
export function redo<T>(history: History<T>, present: T): Step<T> | null {
  if (history.future.length === 0) return null
  return {
    history: { past: [...history.past, present], future: history.future.slice(1) },
    present: history.future[0],
  }
}

/**
 * Applies `update` to every saved step (used to re-place them when the layout changes).
 * Returns `history` itself when no step changes.
 */
export function mapHistory<T>(history: History<T>, update: (state: T) => T): History<T> {
  const past = history.past.map(update)
  const future = history.future.map(update)
  const same = (a: T[], b: T[]) => a.every((s, i) => s === b[i])
  return same(past, history.past) && same(future, history.future) ? history : { past, future }
}
