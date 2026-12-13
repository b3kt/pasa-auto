import { ref } from 'vue'
import { Dark } from 'quasar'
import { defineBoot } from '#q-app/wrappers'

const STORAGE_KEY = 'theme'
const isDark = ref(false)

function readStored() {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value === 'dark' || value === 'light' ? value : null
  } catch {
    return null
  }
}

function systemPrefersDark() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function apply(theme, persist = true) {
  isDark.value = theme === 'dark'
  Dark.set(isDark.value)
  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY, isDark.value ? 'dark' : 'light')
    } catch {
      // Storage can be unavailable (private mode); the in-memory theme still works.
    }
  }
}

export function useTheme() {
  return {
    isDark,
    toggle: () => apply(isDark.value ? 'light' : 'dark'),
    set: (theme) => apply(theme)
  }
}

export default defineBoot(({ app }) => {
  const stored = readStored()
  apply(stored || (systemPrefersDark() ? 'dark' : 'light'), false)

  // Follow the OS until the user makes an explicit choice.
  if (!stored && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (event) => {
      if (!readStored()) {
        apply(event.matches ? 'dark' : 'light', false)
      }
    })
  }

  app.config.globalProperties.$theme = useTheme()
})
