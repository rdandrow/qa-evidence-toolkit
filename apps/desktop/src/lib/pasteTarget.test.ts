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

  it('is nothing when every slot is full and none is active', () => {
    expect(pasteTarget(null, { A: image, B: image })).toBeNull()
  })
})
