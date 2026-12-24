import { describe, expect, it } from 'vitest'

let runs = 0

describe('totals', () => {
  it('adds', () => {
    expect(1 + 1).toBe(2)
  })

  it('rounds <half> up', () => {
    expect({ total: 1 }).toEqual({ total: 2 })
  })

  it('passes on retry', { retry: 1 }, () => {
    runs += 1
    expect(runs).toBe(2)
  })

  // oxlint-disable-next-line vitest/no-disabled-tests -- the sample report needs a skipped test
  it.skip('is skipped', () => {})
})
