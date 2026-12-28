/** Stores the app for offline use. Only the built app has a service worker. */
export function registerOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  // After loading, so that storing files doesn't slow down the first visit.
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // The app works without it, just not offline.
    })
  })
}

/** Resolves once everything is stored. Never does where offline use isn't available. */
export const offlineReady = async () => {
  if ('serviceWorker' in navigator) await navigator.serviceWorker.ready
  else await new Promise(() => undefined)
}
