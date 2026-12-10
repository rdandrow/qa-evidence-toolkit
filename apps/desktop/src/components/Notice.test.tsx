import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { NOTICE_MS, useNoticeStore } from '../store/notice'
import { Notice } from './Notice'

const status = () => screen.getByRole('status')

describe('Notice', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useNoticeStore.setState({ notice: null })
  })
  afterEach(() => vi.useRealTimers())

  it('is an empty live region until there is something to say, so the message is announced', () => {
    render(<Notice />)
    expect(status()).toBeEmptyDOMElement()

    act(() => useNoticeStore.getState().show('Copied the image', 'info'))

    expect(status()).toHaveTextContent(/^Copied the image$/)
  })

  it('lets a confirmation go by itself', () => {
    render(<Notice />)
    act(() => useNoticeStore.getState().show('Copied the image', 'info'))

    act(() => vi.advanceTimersByTime(NOTICE_MS - 1))
    expect(status()).toHaveTextContent('Copied the image')
    act(() => vi.advanceTimersByTime(1))

    expect(status()).toBeEmptyDOMElement()
  })

  it('gives a newer message its full time', () => {
    render(<Notice />)
    act(() => useNoticeStore.getState().show('Copied the image', 'info'))
    act(() => vi.advanceTimersByTime(NOTICE_MS - 1))
    act(() => useNoticeStore.getState().show('Saved a.png', 'info'))

    act(() => vi.advanceTimersByTime(NOTICE_MS - 1))

    expect(status()).toHaveTextContent('Saved a.png')
  })

  it('keeps a problem until it is dismissed', () => {
    render(<Notice />)
    act(() => useNoticeStore.getState().show('Every slot is full', 'error'))
    act(() => vi.advanceTimersByTime(NOTICE_MS * 10))
    expect(status()).toHaveTextContent('Every slot is full')

    const dismiss = screen.getByRole('button', { name: 'Dismiss message' })
    dismiss.focus()
    fireEvent.click(dismiss)

    expect(status()).toBeEmptyDOMElement()
    expect(screen.queryByRole('button', { name: 'Dismiss message' })).not.toBeInTheDocument()
    // The button is gone: the focus stays in the same place on the page, not back at its top.
    expect(status()).toHaveFocus()
  })

  it('keeps the place of a focused Dismiss button that goes by itself, and takes no other focus', () => {
    render(<Notice />)
    act(() => useNoticeStore.getState().show('An image is still loading', 'error'))
    screen.getByRole('button', { name: 'Dismiss message' }).focus()

    act(() => useNoticeStore.getState().clear())
    expect(status()).toHaveFocus()

    status().blur()
    act(() => useNoticeStore.getState().show('Every slot is full', 'error'))
    act(() => useNoticeStore.getState().clear())
    expect(status()).not.toHaveFocus()
  })

  it('puts a repeated message on the page anew, so it is announced again', () => {
    render(<Notice />)
    act(() => useNoticeStore.getState().show('Every slot is full', 'error'))
    const first = screen.getByText('Every slot is full')

    act(() => useNoticeStore.getState().show('Every slot is full', 'error'))

    expect(screen.getByText('Every slot is full')).not.toBe(first)
  })
})
