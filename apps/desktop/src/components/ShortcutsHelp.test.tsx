import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useShortcutsHelpStore } from '../store/shortcutsHelp'
import { ShortcutsHelp } from './ShortcutsHelp'

const button = () => screen.getByRole('button', { name: 'Keyboard shortcuts' })
const panel = () => screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })

describe('ShortcutsHelp', () => {
  afterEach(() => {
    cleanup()
    document.body.innerHTML = ''
    useShortcutsHelpStore.setState({ open: false })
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

  describe('focus', () => {
    it('goes to the panel when it opens, and back where it was on Escape', () => {
      render(<ShortcutsHelp />)
      const before = document.createElement('button')
      document.body.append(before)
      before.focus()

      fireEvent.keyDown(before, { key: '?' })
      expect(panel()).toHaveFocus()

      fireEvent.keyDown(panel()!, { key: 'Escape' })
      expect(before).toHaveFocus()
    })

    it('goes back to the button it was opened from', async () => {
      render(<ShortcutsHelp />)
      await userEvent.click(button())
      expect(panel()).toHaveFocus()

      fireEvent.keyDown(panel()!, { key: '?' })

      expect(button()).toHaveFocus()
    })

    it('stays where a press outside put it', async () => {
      render(<ShortcutsHelp />)
      const other = document.createElement('input')
      document.body.append(other)
      await userEvent.click(button())

      await userEvent.click(other)

      expect(panel()).toBeNull()
      expect(other).toHaveFocus()
    })

    it('closes the panel when it moves on with Tab', async () => {
      render(<ShortcutsHelp />)
      const next = document.createElement('button')
      document.body.append(next)
      await userEvent.click(button())

      await userEvent.tab()

      expect(next).toHaveFocus()
      expect(panel()).toBeNull()
    })

    it('leaves the panel open when the whole window loses it', async () => {
      render(<ShortcutsHelp />)
      await userEvent.click(button())

      fireEvent.blur(panel()!, { relatedTarget: null })

      expect(panel()).not.toBeNull()
    })
  })
})
