import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ShortcutsHelp } from './ShortcutsHelp'

const button = () => screen.getByRole('button', { name: 'Keyboard shortcuts' })
const panel = () => screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })

describe('ShortcutsHelp', () => {
  afterEach(() => {
    cleanup()
    document.body.innerHTML = ''
  })

  it('starts closed', () => {
    render(<ShortcutsHelp />)

    expect(panel()).toBeNull()
    expect(button()).toHaveAttribute('aria-expanded', 'false')
  })

  it('opens from its button, listing the shortcuts, and closes from it again', async () => {
    render(<ShortcutsHelp />)

    await userEvent.click(button())

    expect(button()).toHaveAttribute('aria-expanded', 'true')
    const shown = panel()!
    expect(shown).toHaveTextContent('Undo')
    expect(shown).toHaveTextContent('Ctrl+Z')
    expect(shown).toHaveTextContent('New line')
    expect(shown).toHaveTextContent('Shift+Enter')

    await userEvent.click(button())
    expect(panel()).toBeNull()
  })

  it('opens and closes on ?', () => {
    render(<ShortcutsHelp />)

    fireEvent.keyDown(window, { key: '?' })
    expect(panel()).not.toBeNull()

    fireEvent.keyDown(window, { key: '?' })
    expect(panel()).toBeNull()
  })

  it.each([
    ['with ⌘ held (macOS Help search)', { key: '?', metaKey: true }],
    ['with Ctrl held', { key: '?', ctrlKey: true }],
    ['with Alt held', { key: '?', altKey: true }],
    ['on key repeat', { key: '?', repeat: true }],
  ])('ignores ? %s', (_, keys) => {
    render(<ShortcutsHelp />)

    const handled = !fireEvent.keyDown(window, keys)

    expect(panel()).toBeNull()
    expect(handled).toBe(false)
  })

  it('leaves ? to a text field while typing in it', () => {
    render(<ShortcutsHelp />)
    const field = document.createElement('textarea')
    document.body.append(field)

    fireEvent.keyDown(field, { key: '?' })

    expect(panel()).toBeNull()
  })

  it('closes on Escape without passing it on (Escape would also clear the selection)', async () => {
    render(<ShortcutsHelp />)
    await userEvent.click(button())
    const onWindowKey = vi.fn()
    window.addEventListener('keydown', onWindowKey)

    fireEvent.keyDown(document.body, { key: 'Escape' })

    window.removeEventListener('keydown', onWindowKey)
    expect(panel()).toBeNull()
    expect(onWindowKey).not.toHaveBeenCalled()
  })

  it('lets Escape through while closed', () => {
    render(<ShortcutsHelp />)
    const onWindowKey = vi.fn()
    window.addEventListener('keydown', onWindowKey)

    fireEvent.keyDown(document.body, { key: 'Escape' })

    window.removeEventListener('keydown', onWindowKey)
    expect(onWindowKey).toHaveBeenCalledTimes(1)
  })

  it('closes on a press outside it, but not on one inside', async () => {
    render(<ShortcutsHelp />)
    await userEvent.click(button())

    fireEvent.pointerDown(panel()!)
    expect(panel()).not.toBeNull()

    fireEvent.pointerDown(document.body)
    expect(panel()).toBeNull()
  })
})
