<template>
  <router-view v-slot="{ Component }">
    <transition name="app-page" mode="out-in">
      <component :is="Component" :key="$route.fullPath" />
    </transition>
  </router-view>
</template>

<script setup>
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from './stores/auth-store'

// Drop the static splash from index.html once the first route has resolved and can render
useRouter().isReady().finally(() => document.getElementById('app-splash')?.remove())

// Renew or drop a stored session before the first navigation, so the router guard starts from a
// known state instead of a stale token in localStorage
onMounted(async () => {
  try {
    const authStore = useAuthStore()
    await authStore.initializeAuth()
  } catch (error) {
    console.error('Failed to initialize customer auth store:', error)
  }
})
</script>
