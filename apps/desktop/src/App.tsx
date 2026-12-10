import { ComparisonView } from './components/ComparisonView'
import { Notice } from './components/Notice'
import { ShortcutsHelp } from './components/ShortcutsHelp'
import { SlotList } from './components/SlotList'
import { useStrayIntake } from './lib/useStrayIntake'

function App() {
  useStrayIntake()

  return (
    <div className="flex h-full flex-col bg-app text-ink">
      <header className="flex h-12 shrink-0 items-center gap-4 border-b border-line bg-surface px-6">
        <h1 className="shrink-0 text-sm font-semibold">
          QA Evidence Toolkit <span className="ml-1 font-normal text-ink-muted">Compare</span>
        </h1>
        <Notice />
        <ShortcutsHelp />
      </header>
      <main className="flex flex-1 flex-col overflow-auto">
        <SlotList />
        <ComparisonView />
      </main>
    </div>
  )
}

export default App
