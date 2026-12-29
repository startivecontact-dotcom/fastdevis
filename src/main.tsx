import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource-variable/playfair-display/wght-italic.css'
import './lib/google.ts' // en premier : lit la réponse de Google avant l'adresse
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import './style.css'

createRoot(document.getElementById('root')!).render(<App />)

if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
