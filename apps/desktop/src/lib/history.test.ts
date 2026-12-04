import { describe, expect, it } from 'vitest'
import {
  EMPTY_HISTORY,
  mapHistory,
  record,
  redo,
  samePlainData,
  undo,
  withoutRepeats,
  type History,
} from './history'

const steps = (past: string[], future: string[] = []): History<string> => ({ past, future })

describe('record', () => {
  it('saves the state being left, and clears anything to redo', () => {
    expect(record(steps(['a'], ['z']), 'b')).toEqual(steps(['a', 'b']))
  })

  it('drops the oldest step past the limit', () => {
    expect(record(steps(['a', 'b', 'c']), 'd', 3)).toEqual(steps(['b', 'c', 'd']))
  })

  it('keeps nothing with a limit of 0', () => {
    expect(record(steps(['a']), 'b', 0)).toEqual(steps([]))
  })
})

describe('undo', () => {
  it('returns the previous state, and saves the current one to redo', () => {
    const result = undo(steps(['a', 'b'], ['d']), 'c')

    expect(result).toEqual({ history: steps(['a'], ['c', 'd']), present: 'b' })
  })

  it('returns null with nothing to undo', () => {
    expect(undo(EMPTY_HISTORY, 'a')).toBeNull()
  })
})

describe('redo', () => {
  it('returns the next state, and saves the current one to undo', () => {
    const result = redo(steps(['a'], ['c', 'd']), 'b')

    expect(result).toEqual({ history: steps(['a', 'b'], ['d']), present: 'c' })
  })

  it('returns null with nothing to redo', () => {
    expect(redo(steps(['a']), 'b')).toBeNull()
  })

  it('round-trips with undo', () => {
    const start = steps(['a', 'b'], ['d'])
    const undone = undo(start, 'c')!
    expect(redo(undone.history, undone.present)).toEqual({ history: start, present: 'c' })
  })
})

describe('mapHistory', () => {
  it('maps every saved step', () => {
    expect(mapHistory(steps(['a', 'b'], ['c']), (s) => s.toUpperCase())).toEqual(
      steps(['A', 'B'], ['C']),
    )
  })

  it('returns the same history when no step changes', () => {
    const history = steps(['a'], ['b'])

    expect(mapHistory(history, (s) => s)).toBe(history)
  })
})

describe('withoutRepeats', () => {
  const same = (a: string, b: string) => a === b

  it('drops steps that would restore what is already shown, on both sides', () => {
    // Undo from c: c, then b, b, a. Redo: c, d, d.
    const history = steps(['a', 'b', 'b', 'c'], ['c', 'd', 'd'])

    expect(withoutRepeats(history, 'c', same)).toEqual(steps(['a', 'b'], ['d']))
  })

  it('returns the same history when nothing repeats', () => {
    const history = steps(['a', 'b'], ['d'])

    expect(withoutRepeats(history, 'c', same)).toBe(history)
  })
})

describe('samePlainData', () => {
  it('compares plain data by value', () => {
    expect(samePlainData([{ x: 1, points: [1, 2] }], [{ x: 1, points: [1, 2] }])).toBe(true)
    expect(samePlainData([{ x: 1, points: [1, 2] }], [{ x: 1, points: [1, 3] }])).toBe(false)
    expect(samePlainData([{ x: 1 }], [{ x: 1 }, { x: 1 }])).toBe(false)
    expect(samePlainData({ x: 1, y: 2 }, { y: 2, x: 1 })).toBe(true)
    expect(samePlainData({ x: 1 }, { x: 1, y: undefined })).toBe(false)
    expect(samePlainData(null, {})).toBe(false)
    expect(samePlainData([1], { 0: 1 })).toBe(false)
  })
})
