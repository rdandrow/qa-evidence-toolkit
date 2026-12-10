import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useNoticeStore } from './notice'

describe('notice store', () => {
  beforeEach(() => useNoticeStore.setState({ notice: null }))

  it('holds the last message, and clears it', () => {
    useNoticeStore.getState().show('Copied the image', 'info')
    useNoticeStore.getState().show('Every slot is full', 'error')
    expect(useNoticeStore.getState().notice).toMatchObject({ message: 'Every slot is full', tone: 'error' })

    useNoticeStore.getState().clear()
    expect(useNoticeStore.getState().notice).toBeNull()
  })

  it('tells a repeated message from the one before, so it can be announced again', () => {
    useNoticeStore.getState().show('Every slot is full', 'error')
    const first = useNoticeStore.getState().notice

    useNoticeStore.getState().show('Every slot is full', 'error')

    expect(useNoticeStore.getState().notice?.id).not.toBe(first?.id)
  })

  it('clears only a problem with clearProblem', () => {
    useNoticeStore.getState().show('Copied the image', 'info')
    useNoticeStore.getState().clearProblem()
    expect(useNoticeStore.getState().notice).not.toBeNull()

    useNoticeStore.getState().show('Every slot is full', 'error')
    useNoticeStore.getState().clearProblem()
    expect(useNoticeStore.getState().notice).toBeNull()
  })

  it('notifies nobody when there is nothing to clear', () => {
    useNoticeStore.getState().show('Copied the image', 'info')
    const onChange = vi.fn()
    const stop = useNoticeStore.subscribe(onChange)

    useNoticeStore.getState().clearProblem()
    expect(onChange).not.toHaveBeenCalled()

    useNoticeStore.getState().clear()
    useNoticeStore.getState().clear()
    expect(onChange).toHaveBeenCalledTimes(1)
    stop()
  })
})
