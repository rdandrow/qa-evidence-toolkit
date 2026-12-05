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
  const past = limit > 0 ? [...history.past, left].slice(-limit) : []
  return { past, future: [] }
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

/**
 * Drops saved steps that would restore what's already shown: a step equal to the one
 * nearer `present` (or to `present` itself), so every undo and redo changes something.
 * Returns `history` itself when nothing repeats.
 */
export function withoutRepeats<T>(
  history: History<T>,
  present: T,
  same: (a: T, b: T) => boolean,
): History<T> {
  // Walk outward from the present on each side, keeping a step only if it differs from
  // the last one kept.
  function keep(nearestFirst: T[]): T[] {
    const kept: T[] = []
    let last = present
    for (const state of nearestFirst) {
      if (same(state, last)) continue
      kept.push(state)
      last = state
    }
    return kept
  }
  const past = keep(history.past.toReversed()).toReversed()
  const future = keep(history.future)
  return past.length === history.past.length && future.length === history.future.length
    ? history
    : { past, future }
}

/** Deep equality for plain data (primitives, arrays, plain objects), as stores hold. */
export function samePlainData(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const aKeys = Object.keys(a)
  const bKeys = Object.keys(b)
  if (aKeys.length !== bKeys.length) return false
  return aKeys.every(
    (key) =>
      Object.hasOwn(b, key) &&
      samePlainData((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
  )
}
