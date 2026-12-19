import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import DemoHarness from './DemoHarness.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <DemoHarness />
  </StrictMode>,
)
