import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@/index.css'

// Purge stale Elsewhere offline caches left by older map builds.
// This runs once per release marker, even when the old service worker has
// already been unregistered but its cached HTML/CSS/JS is still present.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const appBase = new URL(import.meta.env.BASE_URL, window.location.origin).pathname
  const marker = 'elsewhere-map-cache-refresh-20261231-v2'
  const refreshOnce = async () => {
    let changed = false
    try {
      const registrations = await navigator.serviceWorker.getRegistrations()
      const scoped = registrations.filter((registration) => {
        try {
          return new URL(registration.scope).pathname.startsWith(appBase)
        } catch {
          return false
        }
      })
      if (scoped.length) {
        await Promise.all(scoped.map((registration) => registration.unregister()))
        changed = true
      }
    } catch (error) {
      console.warn('Elsewhere could not inspect service workers:', error)
    }

    if ('caches' in window) {
      try {
        const keys = await window.caches.keys()
        const stale = keys.filter((key) => /elsewhere|workbox-precache/i.test(key))
        if (stale.length) {
          await Promise.all(stale.map((key) => window.caches.delete(key)))
          changed = true
        }
      } catch (error) {
        console.warn('Elsewhere could not clear stale caches:', error)
      }
    }

    try {
      if (changed && !window.sessionStorage.getItem(marker)) {
        window.sessionStorage.setItem(marker, '1')
        window.location.reload()
      }
    } catch {
      // Cache cleanup is complete even if session storage is unavailable.
    }
  }
  refreshOnce()
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <App />
)
