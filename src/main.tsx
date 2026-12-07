import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyLook, lookNow } from './use-look.ts'

// Before the first render, so a light-mode phone after sunset never flashes the day colours
applyLook(lookNow())

const root = document.getElementById('root')
if (!root) throw new Error('index.html is missing its #root element')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Lets the home screen app open with no signal. Production only, so npm run dev
// never has a worker sitting between the browser and Vite (ADR-010)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
  })
}
