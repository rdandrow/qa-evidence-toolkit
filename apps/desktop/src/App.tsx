import { useEffect } from 'react'
import { AppTabs } from './components/AppTabs'
import { ComparisonView } from './components/ComparisonView'
import { Notice } from './components/Notice'
import { ReportView } from './components/ReportView'
import { ShortcutsHelp } from './components/ShortcutsHelp'
import { SlotList } from './components/SlotList'
import { useStrayIntake } from './lib/useStrayIntake'
import { panelId, tabId, useAppViewStore } from './store/appView'

const TITLES = { compare: 'Compare', report: 'Report' } as const

function App() {
  useStrayIntake()
  const view = useAppViewStore((state) => state.view)

  useEffect(() => {
    document.title = `${TITLES[view]} - QA Evidence Toolkit`
  }, [view])

  // Only the shown module is mounted: Compare's keys, pastes and menu commands then can't act
  // on a canvas nobody can see. What either one holds is in the stores, and survives.
  return (
    <div className="flex h-full flex-col bg-app text-ink">
      <header className="flex h-12 shrink-0 items-center gap-4 border-b border-line bg-surface px-6">
        <h1 className="shrink-0 text-sm font-semibold">QA Evidence Toolkit</h1>
        <AppTabs />
        <Notice />
        <ShortcutsHelp />
      </header>
      <main className="flex flex-1 flex-col overflow-auto">
        <div id={panelId(view)} role="tabpanel" aria-labelledby={tabId(view)} className="flex min-h-0 flex-1 flex-col">
          {view === 'compare' ? (
            <>
              <SlotList />
              <ComparisonView />
            </>
          ) : (
            <ReportView />
          )}
        </div>
      </main>
    </div>
  )
}

export default App
