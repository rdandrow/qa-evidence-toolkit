import { SlotList } from './components/SlotList'
import { ComparisonView } from './components/ComparisonView'
import { Notice } from './components/Notice'
import { useStrayIntake } from './lib/useStrayIntake'

function App() {
  useStrayIntake()

  return (
    <div className="flex h-full flex-col bg-neutral-100">
      <header className="flex items-center gap-4 border-b border-neutral-200 bg-white px-4 py-3">
        <h1 className="text-lg font-semibold text-neutral-900">Splitshot</h1>
        <Notice />
      </header>
      <main className="flex flex-1 flex-col items-start gap-6 overflow-auto p-6">
        <SlotList />
        <ComparisonView />
      </main>
    </div>
  )
}

export default App
