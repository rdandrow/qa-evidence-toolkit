import { describe, expect, it } from 'vitest'
import { EMPTY_HISTORY, mapHistory, record, redo, undo, type History } from './history'

const steps = (past: string[], future: string[] = []): History<string> => ({ past, future })

describe('record', () => {
  it('saves the state being left, and clears anything to redo', () => {
    expect(record(steps(['a'], ['z']), 'b')).toEqual(steps(['a', 'b']))
  })

  it('drops the oldest step past the limit', () => {
    expect(record(steps(['a', 'b', 'c']), 'd', 3)).toEqual(steps(['b', 'c', 'd']))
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
