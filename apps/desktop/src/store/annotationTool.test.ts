import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_STYLE } from '../lib/annotations'
import { useAnnotationToolStore } from './annotationTool'

const state = () => useAnnotationToolStore.getState()

describe('useAnnotationToolStore', () => {
  beforeEach(() => {
    useAnnotationToolStore.setState({ tool: 'select', style: DEFAULT_STYLE })
  })

  it('starts with the select tool and the default style', () => {
    expect(state().tool).toBe('select')
    expect(state().style).toEqual(DEFAULT_STYLE)
  })

  it('switches tools', () => {
    state().setTool('marker')

    expect(state().tool).toBe('marker')
  })

  it('changes the color and stroke width independently', () => {
    state().setColor('#0000ff')
    state().setStrokeWidth(8)

    expect(state().style).toEqual({ color: '#0000ff', strokeWidth: 8 })
  })

  it('does not notify subscribers when nothing changes', () => {
    const listener = vi.fn()
    const unsubscribe = useAnnotationToolStore.subscribe(listener)

    state().setTool('select')
    state().setColor(DEFAULT_STYLE.color)
    state().setStrokeWidth(DEFAULT_STYLE.strokeWidth)
    unsubscribe()

    expect(listener).not.toHaveBeenCalled()
  })
})
