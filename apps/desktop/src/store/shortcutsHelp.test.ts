import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useShortcutsHelpStore } from './shortcutsHelp'

describe('shortcuts help store', () => {
  beforeEach(() => useShortcutsHelpStore.setState({ open: false }))

  it('opens and closes, and notifies nobody when nothing changes', () => {
    const onChange = vi.fn()
    const stop = useShortcutsHelpStore.subscribe(onChange)

    useShortcutsHelpStore.getState().setOpen(false)
    expect(onChange).not.toHaveBeenCalled()

    useShortcutsHelpStore.getState().setOpen(true)
    useShortcutsHelpStore.getState().setOpen(true)
    expect(useShortcutsHelpStore.getState().open).toBe(true)
    expect(onChange).toHaveBeenCalledTimes(1)
    stop()
  })
})
