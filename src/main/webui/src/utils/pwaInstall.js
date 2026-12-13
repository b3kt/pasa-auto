import { computed, ref } from 'vue'

// Chromium fires `beforeinstallprompt` once, often before a page component mounts, so the listener
// lives at module scope and the boot file imports this module at startup.
const deferredPrompt = ref(null)
const installed = ref(isStandalone())

function isStandalone() {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    window.navigator.standalone === true
  )
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Suppress the browser's own mini-infobar; the user menu exposes a clearer entry.
    event.preventDefault()
    deferredPrompt.value = event
  })

  window.addEventListener('appinstalled', () => {
    deferredPrompt.value = null
    installed.value = true
  })
}

// True only while the browser is offering an install prompt and the app is not already installed.
export const canInstall = computed(() => !installed.value && deferredPrompt.value !== null)

export const isInstalled = computed(() => installed.value)

// Shows the browser's install prompt. Resolves to true when the user accepted.
export async function promptInstall() {
  const event = deferredPrompt.value
  if (!event) return false

  deferredPrompt.value = null
  event.prompt()
  const choice = await event.userChoice
  return choice?.outcome === 'accepted'
}
