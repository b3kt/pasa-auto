<template>
  <q-page class="flex flex-center column q-pa-md">
    <!--
      A freshly approved Google account has no roles yet, so every menu entry is hidden and every
      endpoint answers 403. Say so, rather than showing an empty shell that looks broken.
    -->
    <q-banner v-if="awaitingRoles" class="full-width bg-warning text-dark q-mb-md" style="max-width: 640px">
      <template v-slot:avatar>
        <q-icon name="hourglass_top" />
      </template>
      {{ $t('pages.indexPage.noRolesBanner') }}
    </q-banner>

    <AttendanceClockCard
      v-if="isKaryawan"
      class="full-width lt-md q-mb-md"
      style="max-width: 640px"
    />

    <img
      alt="Pasa Auto"
      class="full-width"
      :src="isDark ? pasaDark : pasaLight"
      style="display: block; width: 100%; max-width: 640px; height: auto; max-height: 640px"
    >
  </q-page>
</template>

<script setup>
import { computed } from 'vue'
import { useAuthStore } from 'stores/auth-store'
import { Roles } from 'src/constants/roles'
import AttendanceClockCard from 'components/AttendanceClockCard.vue'
import { useTheme } from 'boot/theme'
import pasaLight from 'assets/pasa.svg'
import pasaDark from 'assets/pasa-dark.svg'

const authStore = useAuthStore()
const { isDark } = useTheme()

const awaitingRoles = computed(() => {
  if (!authStore.isLoggedIn) return false
  return (authStore.user?.roles || []).length === 0
})

const isKaryawan = computed(() => (authStore.user?.roles || []).includes(Roles.KARYAWAN))
</script>
