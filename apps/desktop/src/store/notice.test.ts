import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useNoticeStore } from './notice'

describe('notice store', () => {
  beforeEach(() => useNoticeStore.setState({ notice: null }))

  it('holds the last message, and clears it', () => {
    useNoticeStore.getState().show('Copied the image', 'info')
    useNoticeStore.getState().show('Every slot is full', 'error')
    expect(useNoticeStore.getState().notice).toEqual({ message: 'Every slot is full', tone: 'error' })

    useNoticeStore.getState().clear()
    expect(useNoticeStore.getState().notice).toBeNull()
  })

  it('notifies nobody when nothing changes', () => {
    useNoticeStore.getState().show('Copied the image', 'info')
    const onChange = vi.fn()
    const stop = useNoticeStore.subscribe(onChange)

    useNoticeStore.getState().show('Copied the image', 'info')
    expect(onChange).not.toHaveBeenCalled()

    useNoticeStore.getState().clear()
    useNoticeStore.getState().clear()
    expect(onChange).toHaveBeenCalledTimes(1)
    stop()
  })
})
