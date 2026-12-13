<template>
  <q-layout view="lHh Lpr lFf">
    <q-header elevated>
      <q-toolbar>
        <q-btn
          v-if="authStore.isLoggedIn"
          flat
          dense
          round
          icon="menu"
          :aria-label="t('menu')"
          class="lt-md q-mr-sm"
          @click="drawer = !drawer"
        />
        <q-toolbar-title class="text-uppercase text-bold ellipsis">
          {{ $t('app.constant.app_name') }}
        </q-toolbar-title>

        <q-separator vertical inset dark class="q-mx-md gt-sm" />

        <div class="q-pa-sm q-pl-md row items-center gt-sm" >
          <template v-for="menu in linksList" :key="menu.title">
            <template v-if="menu.visible">
              <!-- Single-page items render as a plain button, not a dropdown -->
              <q-btn
                v-if="menu.link"
                flat
                stretch
                no-caps
                :to="menu.link"
                :title="menu.title"
                :icon="menu.icon"
              >
                <span class="q-px-sm" v-if="$q.screen.gt.sm">{{menu.title}}</span>
              </q-btn>

              <q-btn-dropdown
                v-else
                flat
                stretch
                no-caps
                :menu-offset="[0, 18]"
                :menu-anchor="'bottom left'"
                :menu-self="'top left'"
                :title="menu.title"
                :icon="menu.icon"
              >
                <template v-slot:label>
                  <span class="q-px-sm" v-if="$q.screen.gt.sm">{{menu.title}}</span>
                </template>

                <q-list dense>
                  <q-item
                    v-for="child in menu.children"
                    :key="child.title"
                    v-bind="child"
                    clickable
                    v-close-popup
                    :to="child.link"
                    v-show="child.visible"
                  >
                    <q-item-section>
                      <q-item-label class="q-pa-sm">{{ child.title }}</q-item-label>
                    </q-item-section>
                  </q-item>
                </q-list>
              </q-btn-dropdown>
            </template>
          </template>
        </div>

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

          <span v-if="appVersion" class="text-caption q-mr-sm gt-sm">v{{ appVersion }}</span>

          <q-btn flat no-caps v-if="authStore.isLoggedIn" :aria-label="user.username">
            <div class="row items-center no-wrap">
              <q-icon name="person" class="q-mr-xs" />
              <div class="text-center gt-xs">
                {{ user.username }}
              </div>
            </div>
            <q-menu :offset="[0,20]">
              <q-list dense style="min-width: 150px">
                <q-item-label header class="q-py-xs">{{ $t('pages.mainLayout.userInfo') }}</q-item-label>
                <q-item clickable v-close-popup to="/profile">
                  <q-item-section avatar>
                    <q-icon name="person" />
                  </q-item-section>
                  <q-item-section>
                    <q-item-label>{{ user.username }}</q-item-label>
                    <q-item-label caption>{{ user?.roles?.join(', ') }}</q-item-label>
                  </q-item-section>
                </q-item>
                <q-separator v-if="hasRole('Admin') || hasRole('Owner') || hasRole('Karyawan')"/>
                <q-item clickable v-close-popup to="/pazaauto/absensi" v-if="hasRole('Admin') || hasRole('Owner') || hasRole('Karyawan')">
                  <q-item-section avatar>
                    <q-icon name="event_available" />
                  </q-item-section>
                  <q-item-section>
                    <q-item-label>{{ t('app.menu.process.attendance.title') }}</q-item-label>
                  </q-item-section>
                </q-item>
                <q-separator />
                <q-item clickable v-close-popup to="/change-password">
                  <q-item-section avatar>
                    <q-icon name="key" />
                  </q-item-section>
                  <q-item-section>{{ $t('changePassword') }}</q-item-section>
                </q-item>
                <template v-if="canInstall">
                  <q-separator />
                  <q-item clickable v-close-popup @click="installApp">
                    <q-item-section avatar>
                      <q-icon name="install_desktop" />
                    </q-item-section>
                    <q-item-section>
                      <q-item-label>{{ $t('installApp') }}</q-item-label>
                      <q-item-label caption>{{ $t('installAppHint') }}</q-item-label>
                    </q-item-section>
                  </q-item>
                </template>
                <q-separator />
                <q-item-label class="q-py-xs" header>{{ $t('language') }}</q-item-label>
                <q-item
                  v-for="lang in languages"
                  :key="lang.code"
                  clickable
                  v-close-popup
                  @click="applyLanguage(lang.code)"
                >
                  <q-item-section avatar>
                    <q-icon name="check" v-if="locale === lang.code" />
                  </q-item-section>
                  <q-item-section>{{ lang.label }}</q-item-section>
                </q-item>
                <q-separator />
                <q-item clickable v-close-popup @click="handleLogout">
                  <q-item-section avatar>
                    <q-icon name="logout" />
                  </q-item-section>
                  <q-item-section>{{ $t('logout') }}</q-item-section>
                </q-item>
              </q-list>
            </q-menu>
          </q-btn>
          <span v-else>v{{ $q.version }}</span>
        </div>
      </q-toolbar>
    </q-header>

    <!-- Mobile/tablet navigation mirrors the desktop menu above -->
    <q-drawer v-if="authStore.isLoggedIn" v-model="drawer" side="left" bordered class="lt-md">
      <q-list padding>
        <template v-for="menu in linksList" :key="menu.title">
          <template v-if="menu.visible">
            <q-item
              v-if="menu.link"
              v-ripple
              clickable
              :to="menu.link"
              @click="drawer = false"
            >
              <q-item-section avatar>
                <q-icon :name="menu.icon" />
              </q-item-section>
              <q-item-section>{{ menu.title }}</q-item-section>
            </q-item>

            <q-expansion-item v-else :icon="menu.icon" :label="menu.title" expand-icon-toggle>
              <q-list dense padding>
                <q-item
                  v-for="child in visibleChildren(menu)"
                  :key="child.title"
                  v-ripple
                  clickable
                  :to="child.link"
                  @click="drawer = false"
                >
                  <q-item-section avatar>
                    <q-icon :name="child.icon" />
                  </q-item-section>
                  <q-item-section>
                    <q-item-label>{{ child.title }}</q-item-label>
                    <q-item-label v-if="child.caption" caption>{{ child.caption }}</q-item-label>
                  </q-item-section>
                </q-item>
              </q-list>
            </q-expansion-item>
          </template>
        </template>
      </q-list>
    </q-drawer>

    <q-page-container>
      <router-view />
    </q-page-container>
  </q-layout>
</template>

<script setup>
import { computed, ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import { useAuthStore } from 'stores/auth-store'
import { useI18n } from 'vue-i18n'
import langEnUS from 'quasar/lang/en-US'
import langId from 'quasar/lang/id'
import { api } from 'boot/axios'
import { useTheme } from 'boot/theme'
import { canInstall, promptInstall } from '../utils/pwaInstall.js'

const router = useRouter()
const $q = useQuasar()
const { t, locale } = useI18n({ useScope: 'global' })
const { isDark, toggle } = useTheme()
const authStore = useAuthStore()

const user = computed(() => authStore.user)
const appVersion = ref('')
const drawer = ref(false)

const languages = [
  { code: 'id-ID', label: 'Bahasa Indonesia' },
  { code: 'en-US', label: 'English' }
]

const quasarLangByLocale = {
  'id-ID': langId,
  'en-US': langEnUS
}

function applyLanguage(code) {
  locale.value = code
  localStorage.setItem('locale', code)
  $q.lang.set(quasarLangByLocale[code] || langId)
}

async function installApp() {
  await promptInstall()
}

onMounted(async () => {
  applyLanguage(locale.value)
  try {
    const response = await api.get('/health')
    if (response.data && response.data.data) {
      appVersion.value = response.data.data.version || ''
    }
  } catch (e) {
    console.error('Failed to fetch version:', e)
  }
})

const hasRole = (role) => {
  return user.value?.roles?.includes(role) || false
}

const visibleChildren = (menu) => (menu.children || []).filter((child) => child.visible !== false)

const linksList = computed(() => [
  {
    title: t('app.menu.master.title'),
    caption: t('app.menu.master.caption'),
    icon: 'warehouse',
    visible: hasRole('Admin') || hasRole('Owner'),
    children: [

      {
        title: t('app.menu.master.employee.title'),
        caption: t('app.menu.master.employee.caption'),
        icon: 'badge',
        visible: hasRole('Admin') || hasRole('Owner'),
        link: '/pazaauto/karyawan'
      },
      {
        title: t('app.menu.master.service.title'),
        caption: t('app.menu.master.service.caption'),
        icon: 'build',
        visible: hasRole('Admin') || hasRole('Owner'),
        link: '/pazaauto/jasa'
      },
      {
        title: t('app.menu.master.product.title'),
        caption: t('app.menu.master.product.caption'),
        icon: 'inventory_2',
        visible: hasRole('Admin') || hasRole('Owner'),
        link: '/pazaauto/barang'
      },
      {
        title: t('app.menu.master.customer.title'),
        caption: t('app.menu.master.customer.caption'),
        icon: 'people',
        visible: hasRole('Admin') || hasRole('Owner'),
        link: '/pazaauto/pelanggan'
      },
      {
        title: t('app.menu.master.vehicle.title'),
        caption: t('app.menu.master.vehicle.caption'),
        icon: 'directions_car',
        visible: hasRole('Admin') || hasRole('Owner'),
        link: '/pazaauto/kendaraan'
      },
      {
        title: t('app.menu.master.supplier.title'),
        caption: t('app.menu.master.supplier.caption'),
        icon: 'local_shipping',
        visible: hasRole('Admin') || hasRole('Owner'),
        link: '/pazaauto/supplier'
      },
    ]
  },
  {
    title: t('app.menu.process.title'),
    caption: t('app.menu.process.caption'),
    icon: 'conveyor_belt',
    visible: hasRole('Admin') || hasRole('Owner'),
    children: [
      {
        title: 'Booking Pelanggan',
        caption: 'Antrian booking servis dari customer portal',
        icon: 'event_note',
        visible: hasRole('Admin') || hasRole('Owner'),
        link: '/admin/customer-bookings'
      },
      {
        title: t('app.menu.process.order.title'),
        caption: t('app.menu.process.order.caption'),
        icon: 'assignment',
        link: '/pazaauto/spk',
        visible: hasRole('Admin') || hasRole('Owner'),
      }
    ]
  },
  {
    title: t('app.menu.transaction.title'),
    caption: t('app.menu.transaction.caption'),
    icon: 'swap_horiz',
    visible: hasRole('Admin') || hasRole('Owner'),
    children: [
      {
        title: t('app.menu.sales.buy.title'),
        caption: t('app.menu.sales.buy.caption'),
        icon: 'shopping_cart',
        visible: hasRole('Admin') || hasRole('Owner'),
        link: '/pazaauto/pembelian'
      },
      {
        title: t('app.menu.sales.sell.title'),
        caption: t('app.menu.sales.sell.caption'),
        icon: 'sell',
        visible: hasRole('Admin') || hasRole('Owner'),
        link: '/pazaauto/penjualan'
      },
    ]
  },
  {
    title: t('app.menu.report.title'),
    caption: t('app.menu.report.caption'),
    icon: 'analytics',
    visible: hasRole('Admin') || hasRole('Owner'),
    children: [
      {
        title: t('app.menu.summary.title'),
        caption: t('app.menu.summary.caption'),
        icon: 'assessment',
        visible: hasRole('Owner'),
        link: '/pazaauto/summary'
      },
      {
        title: t('app.menu.recap.buy.title'),
        caption: t('app.menu.recap.buy.caption'),
        icon: 'receipt_long',
        visible: hasRole('Admin') || hasRole('Owner'),
        link: '/pazaauto/rekap-pembelian'
      },
      {
        title: t('app.menu.recap.sell.title'),
        caption: t('app.menu.recap.sell.caption'),
        icon: 'bar_chart',
        visible: hasRole('Admin') || hasRole('Owner'),
        link: '/pazaauto/rekap-penjualan'
      },
    ]
  },
  {
    title: t('app.menu.admin.title'),
    caption: t('app.menu.admin.caption'),
    icon: 'settings',
    visible: hasRole('Admin') || hasRole('Owner') || hasRole('Karyawan'),
    children: [
      {
        title: t('app.menu.admin.user.title'),
        caption: t('app.menu.admin.user.caption'),
        icon: 'user',
        visible: hasRole('Owner'),
        link: '/users'
      },
      {
        title: 'Persetujuan Akun',
        caption: 'Akun Google menunggu persetujuan',
        icon: 'how_to_reg',
        visible: hasRole('Owner'),
        link: '/users/pending'
      },
      {
        title: t('app.menu.admin.role.title'),
        caption: t('app.menu.admin.role.caption'),
        icon: 'group',
        visible: hasRole('Owner'),
        link: '/roles'
      },
      {
        title: t('app.menu.admin.clearCache.title'),
        caption: t('app.menu.admin.clearCache.caption'),
        icon: 'cleaning_services',
        visible: hasRole('Admin') || hasRole('Owner') || hasRole('Karyawan'),
        link: '/admin/clear-cache'
      },
      {
        title: t('app.menu.admin.auditTrail.title'),
        caption: t('app.menu.admin.auditTrail.caption'),
        icon: 'history',
        visible: hasRole('Admin') || hasRole('Owner'),
        link: '/admin/audit-trail'
      },
      {
        title: 'Permintaan Tautan Pelanggan',
        caption: 'Persetujuan tautan akun customer portal',
        icon: 'link',
        visible: hasRole('Admin') || hasRole('Owner'),
        link: '/admin/customer-link-requests'
      },
      {
        title: 'Permintaan Klaim Kendaraan',
        caption: 'Persetujuan klaim nopol yang sudah terdaftar',
        icon: 'directions_car',
        visible: hasRole('Admin') || hasRole('Owner'),
        link: '/admin/vehicle-claim-requests'
      },
      {
        title: 'Akses Customer Portal',
        caption: 'Aktif/nonaktifkan customer portal',
        icon: 'toggle_on',
        visible: hasRole('Owner'),
        link: '/admin/customer-access'
      }
    ]
  }
])

async function handleLogout() {
  await authStore.logout()
  // Replace (not push) so the back button can't return to the now-inaccessible page, and go there
  // straight away - the toast is a courtesy, not something the redirect should ever wait on.
  router.replace('/login')
  $q.notify({
    type: 'info',
    message: t('loggedOutSuccessfully'),
  })
}

</script>
