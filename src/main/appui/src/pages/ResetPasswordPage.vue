<template>
  <q-page class="flex flex-center">
    <q-card class="auth-card no-shadow" style="width: min(420px, calc(100vw - 32px)); max-width: 100%">
      <q-card-section>
        <div class="text-h6 text-center q-mb-md">{{ $t('pages.resetPassword.title') }}</div>

        <div v-if="invalidLink" class="q-gutter-md">
          <q-banner class="bg-negative text-white" dense>{{ $t('pages.resetPassword.invalidLink') }}</q-banner>
          <q-btn :label="$t('pages.resetPassword.requestNew')" color="primary" class="full-width"
            to="/forgot-password" />
        </div>

        <q-form v-else @submit="onSubmit" class="q-gutter-md">
          <q-input v-model="password" :label="$t('pages.resetPassword.password')" type="password"
            autocomplete="new-password"
            :rules="[val => !!val && val.length >= 8 || $t('pages.resetPassword.passwordRule')]"
            outlined dense hide-bottom-space>
            <template v-slot:prepend>
              <q-icon name="lock" />
            </template>
          </q-input>

          <q-input v-model="confirmPassword" :label="$t('pages.resetPassword.confirmPassword')" type="password"
            autocomplete="new-password"
            :rules="[val => val === password || $t('pages.resetPassword.mismatch')]"
            outlined dense hide-bottom-space>
            <template v-slot:prepend>
              <q-icon name="lock" />
            </template>
          </q-input>

          <q-banner v-if="error" class="bg-negative text-white" dense>{{ error }}</q-banner>

          <q-btn :label="$t('pages.resetPassword.submit')" type="submit" color="primary" class="full-width"
            :loading="loading" />
        </q-form>
      </q-card-section>
    </q-card>
  </q-page>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import { useAuthStore } from 'stores/auth-store'

const router = useRouter()
const route = useRoute()
const $q = useQuasar()
const { t } = useI18n()
const authStore = useAuthStore()

const token = ref('')
const password = ref('')
const confirmPassword = ref('')
const loading = ref(false)
const error = ref('')
const invalidLink = ref(false)

onMounted(() => {
  token.value = typeof route.query.token === 'string' ? route.query.token : ''
  invalidLink.value = !token.value
  // Keep the one-time token out of the address bar and history once it has been read
  if (route.query.token) {
    router.replace({ path: route.path })
  }
})

const onSubmit = async () => {
  error.value = ''
  loading.value = true
  try {
    await api.post('/api/customer/auth/reset-password', { token: token.value, newPassword: password.value })
    // Every session of the account was ended server-side, including one in this browser
    authStore.clearSession()
    $q.notify({ type: 'positive', message: t('pages.resetPassword.success') })
    router.replace('/login')
  } catch (e) {
    // 410: the link itself is unusable. Anything else (e.g. a 400 for a password the policy rejects)
    // leaves the link unspent, so the customer can correct the form and submit again.
    if (e.response?.status === 410) {
      invalidLink.value = true
    } else {
      error.value = e.response?.data?.error || t('pages.resetPassword.failed')
    }
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.auth-card {
  box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
}
</style>
