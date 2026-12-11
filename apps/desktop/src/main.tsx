import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/inter/400.css'
import '@fontsource/inter/700.css'
import './index.css'
import App from './App.tsx'
import { trackAnnotationHistory } from './store/annotationHistory'
import { syncAnnotationsWithLayout } from './store/annotationLayoutSync'
import { readTestState } from './store/testState'
import { comparisonFindingStub } from './store/comparisonExport'
import { watchUnexportedWork } from './store/unexportedWork'
import { desktopApp } from './lib/desktopApp'
import { loadCanvasFont } from './lib/canvasFont'

// Keep annotations on the images they were drawn on as the layout changes.
syncAnnotationsWithLayout()
// Record annotation changes for undo and redo.
trackAnnotationHistory()

// The desktop app asks before closing while there's work that hasn't been exported.
const app = desktopApp()
if (app) watchUnexportedWork(app.setUnexportedWork)

// End-to-end tests read the app's state through this. Only the e2e build (`--mode e2e`,
// `.env.e2e`) has it: in every other build the condition is a constant false and the
// bundler drops the reader.
if (import.meta.env.VITE_E2E === 'true') {
  window.__compareTest = { state: readTestState, findingStub: () => comparisonFindingStub() }
}

// The canvas font loads before the first draw: a canvas doesn't redraw when a font
// arrives, so text drawn earlier would keep a fallback font. If it can't load, the app
// still starts, and the canvas falls back to the browser's default font.
loadCanvasFont()
  .catch((error: unknown) => console.error(error))
  .finally(() =>
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  )
