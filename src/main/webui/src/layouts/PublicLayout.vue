<template>
  <q-layout view="lHh Lpr lFf">
    <q-header elevated>
      <q-toolbar>
        <q-toolbar-title class="text-uppercase text-bold" shrink>
          {{ $t('app.constant.app_name') }}
        </q-toolbar-title>
        <q-space />
        <div class="q-gutter-sm row items-center no-wrap">
          <q-btn
            flat
            dense
            round
            :icon="isDark ? 'light_mode' : 'dark_mode'"
            :aria-label="isDark ? t('themeToLight') : t('themeToDark')"
            @click="toggle"
          >
            <q-tooltip>{{ isDark ? t('themeToLight') : t('themeToDark') }}</q-tooltip>
          </q-btn>

          <span v-if="appVersion" class="text-caption q-mr-sm">v{{ appVersion }}</span>
          <span v-else class="text-caption q-mr-sm">v{{ $q.version }}</span>
          <q-btn v-if="authStore.isLoggedIn" flat dense icon="logout" :label="$t('logout')" @click="handleLogout" />
        </div>
      </q-toolbar>
    </q-header>

    <q-page-container>
      <router-view />
    </q-page-container>
  </q-layout>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from 'stores/auth-store'
import { api } from 'boot/axios'
import { useTheme } from 'boot/theme'

const router = useRouter()
const $q = useQuasar()
const { t } = useI18n()
const { isDark, toggle } = useTheme()
const authStore = useAuthStore()
const appVersion = ref('')

onMounted(async () => {
  try {
    const response = await api.get('/health')
    if (response.data && response.data.data) {
      appVersion.value = response.data.data.version || ''
    }
  } catch (e) {
    console.error('Failed to fetch version:', e)
  }
})

async function handleLogout() {
  await authStore.logout()
  $q.notify({
    type: 'info',
    message: t('loggedOutSuccessfully'),
  })
  router.push('/login')
}
</script>
