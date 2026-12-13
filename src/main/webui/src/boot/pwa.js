import { defineBoot } from '#q-app/wrappers'
import { canInstall, isInstalled, promptInstall } from '../utils/pwaInstall.js'

// Importing the module attaches the beforeinstallprompt listener at app startup, before any layout
// or page mounts; a prompt fired on the login page would otherwise be lost.
export default defineBoot(({ app }) => {
  // Getters keep the reactive flags usable from Options API templates, which do not unwrap refs held
  // in globalProperties.
  app.config.globalProperties.$pwa = {
    get canInstall() {
      return canInstall.value
    },
    get installed() {
      return isInstalled.value
    },
    promptInstall
  }
})
