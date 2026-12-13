<template>
  <q-page class="flex flex-center">
    <q-card class="auth-card no-shadow" style="width: min(420px, calc(100vw - 32px)); max-width: 100%">
      <q-card-section class="text-center q-gutter-md">
        <div class="text-h6">{{ $t('pages.verifyEmail.title') }}</div>

        <div v-if="status === 'verifying'">
          <q-spinner size="40px" color="primary" />
          <div class="q-mt-sm">{{ $t('pages.verifyEmail.verifying') }}</div>
        </div>

        <template v-else>
          <q-icon :name="status === 'verified' ? 'mark_email_read' : 'error_outline'" size="56px"
            :color="status === 'verified' ? 'positive' : 'negative'" />
          <div>{{ message }}</div>
          <q-btn :label="$t('pages.verifyEmail.continue')" color="primary" class="full-width"
            :to="authStore.canBrowse ? '/' : '/login'" />
        </template>
      </q-card-section>
    </q-card>
  </q-page>
</template>

<script setup>
import { computed, ref, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import { useAuthStore } from 'stores/auth-store'

const router = useRouter()
const route = useRoute()
const { t } = useI18n()
const authStore = useAuthStore()

// verifying | verified | invalid | failed
const status = ref('verifying')

const message = computed(() => ({
  verified: t('pages.verifyEmail.success'),
  invalid: t('pages.verifyEmail.invalidLink'),
  failed: t('pages.verifyEmail.failed')
})[status.value])

// Works without a session: the link is often opened on another device than the one signed in
onMounted(async () => {
  const token = typeof route.query.token === 'string' ? route.query.token : ''
  // Keep the one-time token out of the address bar and history once it has been read
  if (route.query.token) {
    router.replace({ path: route.path })
  }
  if (!token) {
    status.value = 'invalid'
    return
  }
  try {
    await api.post('/api/customer/auth/verify-email', { token })
    status.value = 'verified'
  } catch (e) {
    status.value = e.response?.status === 410 ? 'invalid' : 'failed'
  }
})
</script>

<style scoped>
.auth-card {
  box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
}
</style>
