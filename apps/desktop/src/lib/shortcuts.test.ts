import { describe, expect, it } from 'vitest'
import { isApplePlatform, shortcutGroups, textEditingHint, withShortcut } from './shortcuts'

describe('isApplePlatform', () => {
  it.each(['MacIntel', 'macOS', 'iPhone', 'iPad', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'])(
    'is true for %s',
    (platform) => expect(isApplePlatform(platform)).toBe(true),
  )

  it.each(['Win32', 'Linux x86_64', 'Windows', ''])('is false for %s', (platform) =>
    expect(isApplePlatform(platform)).toBe(false),
  )
})

describe('withShortcut', () => {
  it('adds the first key for the platform, and leaves an action with none alone', () => {
    expect(withShortcut('Redo', true)).toBe('Redo (⇧⌘Z)')
    expect(withShortcut('Redo', false)).toBe('Redo (Ctrl+Shift+Z)')
    expect(withShortcut('Rectangle', true)).toBe('Rectangle')
  })

  it('can say more than the action’s name before the key', () => {
    expect(withShortcut('Export the report', true, 'Export report.md and its attachments')).toBe(
      'Export report.md and its attachments (⌘S)',
    )
  })
})

describe('shortcutGroups', () => {
  it('lists opening images only where there is a menu for it, the desktop app', () => {
    const actions = (desktop: boolean) =>
      shortcutGroups(true, desktop).flatMap((group) => group.shortcuts.map((shortcut) => shortcut.action))
    expect(actions(true)).toContain('Open images')
    expect(actions(false)).not.toContain('Open images')
  })

  const keysFor = (apple: boolean, action: string) =>
    shortcutGroups(apple)
      .flatMap((group) => group.shortcuts)
      .find((s) => s.action === action)?.keys

  it('labels undo and redo with ⌘ on Apple platforms', () => {
    expect(keysFor(true, 'Undo')).toEqual(['⌘Z'])
    expect(keysFor(true, 'Redo')).toEqual(['⇧⌘Z'])
  })

  it('labels undo and redo with Ctrl elsewhere, including Ctrl+Y for redo', () => {
    expect(keysFor(false, 'Undo')).toEqual(['Ctrl+Z'])
    expect(keysFor(false, 'Redo')).toEqual(['Ctrl+Shift+Z', 'Ctrl+Y'])
  })

  it('labels export and copy with ⌘ on Apple platforms and Ctrl elsewhere', () => {
    expect(keysFor(true, 'Export as PNG')).toEqual(['⌘S'])
    expect(keysFor(true, 'Copy the image')).toEqual(['⇧⌘C'])
    expect(keysFor(false, 'Export as PNG')).toEqual(['Ctrl+S'])
    expect(keysFor(false, 'Copy the image')).toEqual(['Ctrl+Shift+C'])
  })

  it('gives Report’s export the same key as Compare’s: it exports whichever tab shows', () => {
    expect(keysFor(true, 'Export the report')).toEqual(keysFor(true, 'Export as PNG'))
    expect(keysFor(false, 'Export the report')).toEqual(['Ctrl+S'])
  })

  it('calls the text keys Return on Apple platforms and Enter elsewhere', () => {
    expect(keysFor(true, 'Finish text')).toEqual(['Return'])
    expect(keysFor(true, 'New line')).toEqual(['⇧Return'])
    expect(keysFor(false, 'Finish text')).toEqual(['Enter'])
    expect(keysFor(false, 'New line')).toEqual(['Shift+Enter'])
  })

  it('lists every shortcut the canvas handles, in groups', () => {
    const groups = shortcutGroups(false)

    expect(groups.map((g) => g.title)).toEqual(['Images', 'Annotations', 'Text', 'Export', 'Report', 'Help'])
    expect(groups.flatMap((g) => g.shortcuts.map((s) => s.action))).toEqual([
      'Replace a screenshot',
      'Undo',
      'Redo',
      'Delete the selection',
      'Deselect, or cancel a drawing',
      'Finish text',
      'New line',
      'Cancel text',
      'Edit existing text',
      'Export as PNG',
      'Copy the image',
      'Export the report',
      'Show shortcuts',
    ])
  })

  it('says how to replace a screenshot by pasting, with the platform’s key', () => {
    const replaceKeys = (apple: boolean) => shortcutGroups(apple)[0].shortcuts[0].keys

    expect(replaceKeys(true)).toEqual(['Click its slot, then ⌘V'])
    expect(replaceKeys(false)).toEqual(['Click its slot, then Ctrl+V'])
  })
})

describe('textEditingHint', () => {
  it('names the platform’s keys', () => {
    expect(textEditingHint(true)).toBe('Return to finish · ⇧Return for a new line')
    expect(textEditingHint(false)).toBe('Enter to finish · Shift+Enter for a new line')
  })
})
