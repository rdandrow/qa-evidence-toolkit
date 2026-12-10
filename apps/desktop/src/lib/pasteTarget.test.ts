import { describe, expect, it } from 'vitest'
import { pasteTarget } from './pasteTarget'

const image = { name: 'shot.png', dataUrl: 'data:image/png;base64,abc', width: 100, height: 50 }

describe('pasteTarget', () => {
  it('is the active slot, even when it already holds an image', () => {
    expect(pasteTarget('B', { A: null, B: image })).toBe('B')
  })

  it('is the first empty slot when no slot is active', () => {
    expect(pasteTarget(null, { A: null, B: null })).toBe('A')
    expect(pasteTarget(null, { A: image, B: null })).toBe('B')
  })

  it('prefers an empty slot with no image on the way', () => {
    expect(pasteTarget(null, { A: null, B: null }, ['A'])).toBe('B')
  })

  it('falls back to an empty slot that is still loading, so a newer paste replaces the one on the way', () => {
    expect(pasteTarget(null, { A: null, B: image }, ['A'])).toBe('A')
    expect(pasteTarget(null, { A: null, B: null }, ['A', 'B'])).toBe('A')
  })

  it('goes by the order of the slots on the page, not the order they were added in', () => {
    expect(pasteTarget(null, { A: image, B: image, D: null, C: null })).toBe('C')
  })

  it('is nothing when every slot is full and none is active', () => {
    expect(pasteTarget(null, { A: image, B: image })).toBeNull()
  })
})
