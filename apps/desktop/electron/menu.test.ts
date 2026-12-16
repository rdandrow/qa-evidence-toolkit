// @vitest-environment node
import type { MenuItemConstructorOptions } from 'electron'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EXPORT_LABELS, menuItemStates, menuTemplate, routeCommand, withoutRepeats } from './menu'
import type { MenuCommand } from '../src/lib/desktopApp'

const items = (template: MenuItemConstructorOptions[]): MenuItemConstructorOptions[] =>
  template.flatMap((item) => [item, ...(Array.isArray(item.submenu) ? items(item.submenu) : [])])

function setup(development = false) {
  const send = vi.fn<(command: MenuCommand) => void>()
  const all = items(menuTemplate({ send, development }))
  const choose = (id: string, byKey = false) => {
    const click = all.find((item) => item.id === id)?.click as ((...args: unknown[]) => void) | undefined
    if (!click) throw new Error(`No menu item ${id}`)
    click({}, undefined, { triggeredByAccelerator: byKey })
  }
  return { send, all, choose }
}

describe('menuTemplate', () => {
  it.each<[MenuCommand, string]>([
    ['open', 'CmdOrCtrl+O'],
    ['export', 'CmdOrCtrl+S'],
    ['copy', 'Shift+CmdOrCtrl+C'],
    ['undo', 'CmdOrCtrl+Z'],
    ['redo', 'Shift+CmdOrCtrl+Z'],
  ])('has %s on %s, which tells the page', (command, accelerator) => {
    const { send, all, choose } = setup()

    expect(all.find((item) => item.id === command)?.accelerator).toBe(accelerator)
    choose(command)

    expect(send).toHaveBeenCalledExactlyOnceWith(command)
  })

  it('opens the shortcuts panel from the Help menu', () => {
    const { send, choose } = setup()
    choose('shortcuts')
    expect(send).toHaveBeenCalledExactlyOnceWith('shortcuts')
  })

  it('has the standard roles text fields and windows need', () => {
    const roles = setup().all.map((item) => item.role)
    expect(roles).toEqual(expect.arrayContaining(['appMenu', 'cut', 'copy', 'paste', 'selectAll', 'close', 'windowMenu']))
  })

  it('never offers to reload: that would throw the work away', () => {
    const roles = [...setup().all, ...setup(true).all].map((item) => item.role)
    expect(roles).not.toContain('reload')
    expect(roles).not.toContain('forceReload')
    expect(roles).not.toContain('viewMenu')
  })

  it('shows the developer tools only in development', () => {
    expect(setup(true).all.map((item) => item.role)).toContain('toggleDevTools')
    expect(setup(false).all.map((item) => item.role)).not.toContain('toggleDevTools')
  })

  it('starts with export and copy off: there is no image yet', () => {
    const off = setup().all.filter((item) => item.enabled === false).map((item) => item.id)
    expect(off).toEqual(['export', 'copy'])
  })
})

describe('menuItemStates', () => {
  it('names Export for the tab showing, and offers Copy in Compare only', () => {
    expect(menuItemStates({ view: 'compare', canExport: true })).toEqual({
      export: { label: 'Export PNG…', enabled: true },
      copy: { enabled: true },
    })
    expect(menuItemStates({ view: 'report', canExport: true })).toEqual({
      export: { label: 'Export Report…', enabled: true },
      copy: { enabled: false },
    })
  })

  it.each(['compare', 'report'] as const)('keeps the name and turns both off with nothing to export in %s', (view) => {
    expect(menuItemStates({ view, canExport: false })).toEqual({
      export: { label: EXPORT_LABELS[view], enabled: false },
      copy: { enabled: false },
    })
  })

  // The page is the only sender, but what it sends is still input.
  it.each([
    undefined,
    null,
    true,
    'report',
    {},
    { view: 'report' },
    { view: 'triage', canExport: true },
    { view: 'toString', canExport: true },
    { view: 'report', canExport: 'yes' },
    { view: 'report', canExport: 1 },
  ])('offers nothing for %j', (state) => {
    const states = menuItemStates(state)
    expect(states.export.enabled).toBe(false)
    expect(states.copy.enabled).toBe(false)
    expect(Object.values(EXPORT_LABELS)).toContain(states.export.label)
  })

  it('starts the menu as Compare with nothing to export', () => {
    const { all } = setup()
    expect(all.find((item) => item.id === 'export')?.label).toBe(menuItemStates(undefined).export.label)
    expect(menuItemStates(undefined).export.label).toBe('Export PNG…')
  })
})

describe('routeCommand', () => {
  const routes = () => ({ toPage: vi.fn<(command: MenuCommand) => void>(), toNative: vi.fn<(action: string) => void>() })

  it('gives a command to the page', () => {
    const to = routes()
    routeCommand('undo', false, to)
    expect(to.toPage).toHaveBeenCalledExactlyOnceWith('undo')
    expect(to.toNative).not.toHaveBeenCalled()
  })

  it.each([['undo', 'undo:'], ['redo', 'redo:']] as const)(
    'gives %s to the file name being typed while a dialog is open',
    (command, action) => {
      const to = routes()
      routeCommand(command, true, to)
      expect(to.toNative).toHaveBeenCalledExactlyOnceWith(action)
      expect(to.toPage).not.toHaveBeenCalled()
    },
  )

  it('drops everything else while a dialog is open', () => {
    const to = routes()
    for (const command of ['open', 'export', 'copy', 'shortcuts'] as const) routeCommand(command, true, to)
    expect(to.toPage).not.toHaveBeenCalled()
    expect(to.toNative).not.toHaveBeenCalled()
  })
})

describe('withoutRepeats', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('acts once while a key is held, and again on the next press', () => {
    const act = vi.fn<() => void>()
    const press = withoutRepeats(act)

    press(true)
    for (let i = 0; i < 40; i++) {
      vi.advanceTimersByTime(90)
      press(true)
    }
    expect(act).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(700)
    press(true)
    expect(act).toHaveBeenCalledTimes(2)
  })

  it('never ignores the mouse', () => {
    const act = vi.fn<() => void>()
    const press = withoutRepeats(act)
    press(true)
    press(false)
    press(false)
    expect(act).toHaveBeenCalledTimes(3)
  })

  it('counts a key pressed right after the mouse', () => {
    const act = vi.fn<() => void>()
    const press = withoutRepeats(act)
    press(false)
    press(true)
    expect(act).toHaveBeenCalledTimes(2)
  })

  it.each([['export', 1], ['copy', 1], ['undo', 3], ['redo', 3]] as const)(
    'holding the key for %s tells the page %i time(s) for three repeats',
    (command, times) => {
      const { send, choose } = setup()
      for (let i = 0; i < 3; i++) choose(command, true)
      expect(send).toHaveBeenCalledTimes(times)
    },
  )
})
