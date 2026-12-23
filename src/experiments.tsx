import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import './index.css'
import { ExperimentsPage } from './ExperimentsPage'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ExperimentsPage />
  </StrictMode>,
)
