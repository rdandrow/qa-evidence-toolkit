import { useRef, type KeyboardEvent } from 'react'
import { panelId, tabId, useAppViewStore, type AppView } from '../store/appView'

const TABS: { view: AppView; label: string }[] = [
  { view: 'compare', label: 'Compare' },
  { view: 'report', label: 'Report' },
]

/**
 * The suite's modules, as tabs in the header. One tab stop: the arrow keys, Home and End move
 * between the tabs and show each one (the ARIA tabs pattern, with automatic activation).
 */
export function AppTabs() {
  const view = useAppViewStore((state) => state.view)
  const setView = useAppViewStore((state) => state.setView)
  const buttons = useRef(new Map<AppView, HTMLButtonElement>())

  function onKeyDown(event: KeyboardEvent) {
    const at = TABS.findIndex((tab) => tab.view === view)
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: TABS.length - 1 }[event.key]
    if (to === undefined) return
    event.preventDefault()
    const next = TABS[(to + TABS.length) % TABS.length].view
    setView(next)
    buttons.current.get(next)?.focus()
  }

  return (
    <div role="tablist" aria-label="Module" className="flex gap-1">
      {TABS.map((tab) => {
        const selected = tab.view === view
        return (
          <button
            key={tab.view}
            ref={(button) => {
              if (button) buttons.current.set(tab.view, button)
              else buttons.current.delete(tab.view)
            }}
            type="button"
            role="tab"
            id={tabId(tab.view)}
            aria-selected={selected}
            // Only the shown tab's panel is in the page.
            aria-controls={selected ? panelId(tab.view) : undefined}
            tabIndex={selected ? 0 : -1}
            onClick={() => setView(tab.view)}
            onKeyDown={onKeyDown}
            className="h-control rounded-control px-3 text-ui text-ink not-aria-selected:hover:bg-hover aria-selected:bg-accent aria-selected:text-on-accent"
          >
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}
