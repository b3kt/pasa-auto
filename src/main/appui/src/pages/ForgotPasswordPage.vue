<template>
  <q-page class="flex flex-center">
    <q-card class="auth-card no-shadow" style="width: min(420px, calc(100vw - 32px)); max-width: 100%">
      <q-card-section>
        <div class="text-h6 text-center q-mb-md">
          {{ sentTo ? $t('pages.forgotPassword.sentTitle') : $t('pages.forgotPassword.title') }}
        </div>

        <!-- The server answers the same whether or not the address is registered (ADR-0014) -->
        <div v-if="sentTo" class="q-gutter-md">
          <p>{{ $t('pages.forgotPassword.sent', { email: sentTo }) }}</p>
          <p class="text-caption text-grey-7">{{ $t('pages.forgotPassword.phoneOnly') }}</p>
          <q-btn :label="$t('pages.forgotPassword.backToLogin')" color="primary" class="full-width" to="/login" />
        </div>

        <q-form v-else @submit="onSubmit" class="q-gutter-md">
          <p class="text-body2">{{ $t('pages.forgotPassword.intro') }}</p>
          <q-input v-model="email" :label="$t('pages.forgotPassword.email')" type="email" autocomplete="email"
            :rules="[
              val => !!val?.trim() || $t('pages.forgotPassword.emailRequired'),
              val => /^[^\s@]+@[^\s@]+$/.test(val.trim()) || $t('pages.forgotPassword.emailInvalid')
            ]" outlined dense hide-bottom-space>
            <template v-slot:prepend>
              <q-icon name="email" />
            </template>
          </q-input>

          <q-banner v-if="error" class="bg-negative text-white" dense>{{ error }}</q-banner>

          <div class="col">
            <q-btn :label="$t('pages.forgotPassword.submit')" type="submit" color="primary" class="full-width"
              :loading="loading" />
          </div>
          <p class="text-caption text-grey-7">{{ $t('pages.forgotPassword.phoneOnly') }}</p>
          <div class="text-center">
            <router-link to="/login">{{ $t('pages.forgotPassword.backToLogin') }}</router-link>
          </div>
        </q-form>
      </q-card-section>
    </q-card>
  </q-page>
</template>

<script setup>
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'

const { t } = useI18n()

const email = ref('')
const sentTo = ref('')
const loading = ref(false)
const error = ref('')

const onSubmit = async () => {
  error.value = ''
  loading.value = true
  try {
    const address = email.value.trim()
    await api.post('/api/customer/auth/forgot-password', { email: address })
    sentTo.value = address
  } catch (e) {
    error.value = e.response?.data?.error || t('pages.forgotPassword.failed')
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
