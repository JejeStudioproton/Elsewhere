import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@/index.css'

// Remove legacy service workers left by older deployments. A stale worker can
// serve an HTML/JS bundle from one release alongside missing CSS assets.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const appBase = new URL(import.meta.env.BASE_URL, window.location.origin).pathname
  navigator.serviceWorker.getRegistrations().then(async (registrations) => {
    const legacy = registrations.filter((registration) => {
      try {
        return new URL(registration.scope).pathname.startsWith(appBase)
      } catch {
        return false
      }
    })
    if (!legacy.length) return

    await Promise.all(legacy.map((registration) => registration.unregister()))

    if ('caches' in window) {
      const keys = await window.caches.keys()
      await Promise.all(
        keys
          .filter((key) => key.toLowerCase().includes('elsewhere'))
          .map((key) => window.caches.delete(key))
      )
    }

    // Reload once so the page and its hashed CSS/JS assets are fetched fresh.
    const marker = 'elsewhere-legacy-worker-cleaned-v1'
    try {
      if (!window.sessionStorage.getItem(marker)) {
        window.sessionStorage.setItem(marker, '1')
        window.location.reload()
      }
    } catch {
      // If storage is unavailable, the worker is still unregistered and caches cleared.
    }
  }).catch((error) => {
    console.warn('Elsewhere could not clean up legacy offline cache:', error)
  })
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <App />
)
