import { register } from 'register-service-worker'

// The worker activates new builds immediately (skipWaiting + clientsClaim) and cleans the previous
// build's precache, so a page still running the old build would fail to lazy-load its next route.
// Reload once when a new worker takes over; the first install (no previous controller) needs none.
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
  let reloading = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return
    reloading = true
    window.location.reload()
  })
}

// The ready(), registered(), cached(), updatefound() and updated()
// events passes a ServiceWorkerRegistration instance in their arguments.
// ServiceWorkerRegistration: https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration

register(process.env.SERVICE_WORKER_FILE, {
    // The registrationOptions object will be passed as the second argument
    // to ServiceWorkerContainer.register()
    // https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register#Parameter

    // The worker must control the whole staff app (it is served from /). The customer portal under
    // /app/ registers its own worker with a narrower scope, which takes precedence for its pages.
    registrationOptions: { scope: '/' },

    ready(/* registration */) {
        console.log('App is being served from cache by a service worker.')
    },

    registered(/* registration */) {
        console.log('Service worker has been registered.')
    },

    cached(/* registration */) {
        console.log('Content has been cached for offline use.')
    },

    updatefound(/* registration */) {
        console.log('New content is downloading.')
    },

    updated(/* registration */) {
        console.log('New content is available; please refresh.')
    },

    offline() {
        console.log('No internet connection found. App is running in offline mode.')
    },

    error(err) {
        console.error('Error during service worker registration:', err)
    }
})
