import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { syncAnnotationsWithLayout } from './store/annotationLayoutSync'

// Keep annotations on the images they were drawn on as the layout changes.
syncAnnotationsWithLayout()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
