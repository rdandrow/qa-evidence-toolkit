import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { trackAnnotationHistory } from './store/annotationHistory'
import { syncAnnotationsWithLayout } from './store/annotationLayoutSync'
import { readTestState } from './store/testState'

// Keep annotations on the images they were drawn on as the layout changes.
syncAnnotationsWithLayout()
// Record annotation changes for undo and redo.
trackAnnotationHistory()

// End-to-end tests read the app's state through this. Only the e2e build (`--mode e2e`,
// `.env.e2e`) has it: in every other build the condition is a constant false and the
// bundler drops the reader.
if (import.meta.env.VITE_E2E === 'true') window.__compareTest = { state: readTestState }

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
