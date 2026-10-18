<template>
  <!-- Verification is asked for, never required (ADR-0014): the portal works the same either way -->
  <q-banner class="bg-info text-white">
    <template v-slot:avatar>
      <q-icon name="mark_email_unread" />
    </template>
    {{ $t('emailVerification.banner', { email }) }}
    <template v-slot:action>
      <q-btn flat color="white" :label="$t('emailVerification.resend')" :loading="sending"
        :disable="!authStore.isLoggedIn" @click="resend" />
    </template>
  </q-banner>
</template>

<script setup>
import { ref } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import { useAuthStore } from 'stores/auth-store'

const props = defineProps({
  email: { type: String, required: true }
})
// Emitted when the server says the email is verified already (e.g. through the link on another device)
const emit = defineEmits(['verified'])

const $q = useQuasar()
const { t } = useI18n()
const authStore = useAuthStore()
const sending = ref(false)

async function resend() {
  sending.value = true
  try {
    const response = await api.post('/api/customer/auth/resend-verification')
    if (response.data?.data?.alreadyVerified) {
      $q.notify({ type: 'info', message: t('emailVerification.alreadyVerified') })
      emit('verified')
    } else {
      $q.notify({ type: 'positive', message: t('emailVerification.sent', { email: props.email }) })
    }
  } catch (e) {
    if (e.response?.status === 429) {
      $q.notify({ type: 'warning', message: t('emailVerification.tooSoon') })
    } else {
      $q.notify({ type: 'negative', message: t('emailVerification.failed') })
    }
  } finally {
    sending.value = false
  }
}
</script>
