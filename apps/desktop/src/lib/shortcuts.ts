/**
 * The keyboard and pointer shortcuts the canvas handles, and Report's one, labelled for the
 * user's platform, for the shortcuts panel and the text editor's hint. Keep in step with
 * `useAnnotationKeyboard`, `useReportKeyboard`, `TextEditor`, the text tool's double-click, and
 * `useSlotPaste`.
 * Opening images is in the desktop app's menu only. The paste entry describes replacing an image: an empty slot needs no click first.
 */

/** True on macOS and iOS, where shortcuts use ⌘ and the Enter key is labelled Return. */
export function isApplePlatform(platform: string): boolean {
  return /mac|iphone|ipad|ipod/i.test(platform)
}

export interface Shortcut {
  action: string
  /** Alternative keys, any of which works. */
  keys: string[]
}

export interface ShortcutGroup {
  title: string
  shortcuts: Shortcut[]
}

const returnKey = (apple: boolean) => (apple ? 'Return' : 'Enter')
const shiftReturn = (apple: boolean) => (apple ? '⇧Return' : 'Shift+Enter')

export function shortcutGroups(apple: boolean, desktop = false): ShortcutGroup[] {
  return [
    {
      title: 'Images',
      shortcuts: [
        ...(desktop ? [{ action: 'Open images', keys: [apple ? '⌘O' : 'Ctrl+O'] }] : []),
        { action: 'Replace a screenshot', keys: [`Click its slot, then ${apple ? '⌘V' : 'Ctrl+V'}`] },
      ],
    },
    {
      title: 'Annotations',
      shortcuts: [
        { action: 'Undo', keys: [apple ? '⌘Z' : 'Ctrl+Z'] },
        { action: 'Redo', keys: apple ? ['⇧⌘Z'] : ['Ctrl+Shift+Z', 'Ctrl+Y'] },
        { action: 'Delete the selection', keys: apple ? ['Delete'] : ['Delete', 'Backspace'] },
        { action: 'Deselect, or cancel a drawing', keys: ['Esc'] },
      ],
    },
    {
      title: 'Text',
      shortcuts: [
        { action: 'Finish text', keys: [returnKey(apple)] },
        { action: 'New line', keys: [shiftReturn(apple)] },
        { action: 'Cancel text', keys: ['Esc'] },
        { action: 'Edit existing text', keys: ['Double-click'] },
      ],
    },
    {
      title: 'Export',
      shortcuts: [
        { action: 'Export as PNG', keys: [apple ? '⌘S' : 'Ctrl+S'] },
        { action: 'Copy the image', keys: [apple ? '⇧⌘C' : 'Ctrl+Shift+C'] },
      ],
    },
    { title: 'Report', shortcuts: [{ action: 'Export the report', keys: [apple ? '⌘S' : 'Ctrl+S'] }] },
    { title: 'Help', shortcuts: [{ action: 'Show shortcuts', keys: ['?'] }] },
  ]
}

/**
 * A listed action with its first shortcut, for the tooltip of the control that does the same.
 * `text` is what the tooltip says before the key, when that's more than the action's name.
 */
export function withShortcut(action: string, apple: boolean, text = action): string {
  const key = shortcutGroups(apple)
    .flatMap((group) => group.shortcuts)
    .find((shortcut) => shortcut.action === action)?.keys[0]
  return key ? `${text} (${key})` : text
}

/** The reminder shown under the text editor while typing. */
export function textEditingHint(apple: boolean): string {
  return `${returnKey(apple)} to finish · ${shiftReturn(apple)} for a new line`
}

/** Whether this browser runs on an Apple platform. */
export function runningOnApple(): boolean {
  return typeof navigator !== 'undefined' && isApplePlatform(navigator.platform || navigator.userAgent)
}
