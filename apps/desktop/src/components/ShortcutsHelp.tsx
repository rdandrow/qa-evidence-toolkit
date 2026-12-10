import { useEffect, useId, useRef, type FocusEvent } from 'react'
import { runningOnApple, shortcutGroups } from '../lib/shortcuts'
import { isTyping } from '../lib/useAnnotationKeyboard'
import { useShortcutsHelpStore } from '../store/shortcutsHelp'

/**
 * A "?" button that opens a panel listing the canvas shortcuts. The ? key toggles it too,
 * except while typing. Escape, a press outside, or Tab out of it closes it. The panel takes
 * the focus while it's open, and Escape and ? give it back. The canvas shortcuts pause meanwhile (see `ComparisonView`).
 */
export function ShortcutsHelp() {
  const open = useShortcutsHelpStore((state) => state.open)
  const setOpen = useShortcutsHelpStore((state) => state.setOpen)
  const root = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const focusedBefore = useRef<Element | null>(null)
  const panelId = useId()
  const titleId = useId()

  useEffect(() => {
    if (!open || panel.current?.contains(document.activeElement)) return
    focusedBefore.current = document.activeElement
    panel.current?.focus()
  }, [open])

  // ? toggles the panel from anywhere outside a text field.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== '?' || isTyping(event.target)) return
      // ⌘? is the macOS Help search; a held key would toggle on every repeat.
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return
      event.preventDefault()
      if (useShortcutsHelpStore.getState().open) closeFromKeyboard()
      else setOpen(true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setOpen])

  // While open, Escape closes it, captured before it reaches the window, where it would
  // also clear the canvas selection. A press outside closes it as well.
  useEffect(() => {
    if (!open) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      closeFromKeyboard()
    }
    function onPointerDown(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open, setOpen])

  // A press outside puts the focus where it landed; from the keyboard it goes back.
  function closeFromKeyboard() {
    useShortcutsHelpStore.getState().setOpen(false)
    if (focusedBefore.current instanceof HTMLElement) focusedBefore.current.focus()
  }

  // Tab moves out of the panel, which would leave it open over whatever has the focus. With
  // no new target the window itself lost the focus, and the panel stays for the return.
  function onBlur(event: FocusEvent<HTMLDivElement>) {
    if (event.relatedTarget && !root.current?.contains(event.relatedTarget)) setOpen(false)
  }

  return (
    <div ref={root} className="relative" onBlur={onBlur}>
      <button
        type="button"
        aria-label="Keyboard shortcuts"
        title="Keyboard shortcuts (?)"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen(!open)}
        className="h-7 w-7 rounded-full border border-neutral-300 text-sm aria-expanded:border-neutral-900 aria-expanded:bg-neutral-900 aria-expanded:text-white"
      >
        ?
      </button>
      {open && (
        <div
          ref={panel}
          id={panelId}
          tabIndex={-1}
          role="dialog"
          aria-labelledby={titleId}
          className="absolute top-full right-0 z-10 mt-2 w-72 rounded-lg border border-neutral-200 bg-white p-3 text-left text-sm shadow-lg"
        >
          <h2 id={titleId} className="mb-2 font-semibold text-neutral-900">
            Keyboard shortcuts
          </h2>
          {shortcutGroups(runningOnApple()).map((group) => (
            <section key={group.title} className="mt-2 first-of-type:mt-0">
              <h3 className="mb-1 text-xs font-medium tracking-wide text-neutral-500 uppercase">
                {group.title}
              </h3>
              <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
                {group.shortcuts.map((shortcut) => (
                  <div key={shortcut.action} className="contents">
                    <dt className="text-neutral-700">{shortcut.action}</dt>
                    <dd className="flex justify-end gap-1">
                      {shortcut.keys.map((key) => (
                        <kbd
                          key={key}
                          className="rounded border border-neutral-300 bg-neutral-50 px-1.5 font-sans text-xs text-neutral-800"
                        >
                          {key}
                        </kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
