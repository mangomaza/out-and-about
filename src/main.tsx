import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { lookAt } from './look.ts'
import { loadLook } from './remembered.ts'
import { applyLook } from './use-look.ts'

function lookNow() {
  return lookAt(
    new Date(),
    loadLook(() => localStorage),
  )
}

// Before the first render, so the page never flashes the other look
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
