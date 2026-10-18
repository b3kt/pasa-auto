<template>
  <q-page padding>
    <GenericTable :rows="rows" :columns="columns" :loading="loading" :pagination="pagination"
                  @update:pagination="Object.assign(pagination, $event)" @request="onRequest" @search="onSearch"
                  row-key="id" :search-placeholder="$t('pages.vehicleClaimRequestsPage.searchPlaceholder')">
      <template v-slot:title>
        <div class="text-h6">{{ $t('pages.vehicleClaimRequestsPage.title') }}</div>
        <div class="text-body2 text-grey-7 q-mb-md">{{ $t('pages.vehicleClaimRequestsPage.description') }}</div>
      </template>

      <template v-slot:toolbar-filters>
        <q-select v-model="filterStatus" :label="$t('pages.vehicleClaimRequestsPage.statusColumn')" dense outlined
                  bg-color="white" :options="statusOptions" emit-value map-options style="min-width: 160px"/>
      </template>

      <template v-slot:body-cell-status="props">
        <q-badge :color="statusColor(props.value)">{{ statusLabel(props.value) }}</q-badge>
      </template>

      <template v-slot:body-cell-actions="props">
        <template v-if="props.row.status === 'PENDING'">
          <q-btn dense flat color="positive" :label="$t('pages.vehicleClaimRequestsPage.actionApprove')"
                 @click.stop="approve(props.row)"/>
          <q-btn dense flat color="negative" :label="$t('pages.vehicleClaimRequestsPage.actionReject')"
                 @click.stop="reject(props.row)"/>
        </template>
      </template>
    </GenericTable>
  </q-page>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import GenericTable from 'components/GenericTable.vue'
import { useClientTable } from 'src/composables/useClientTable'

const $q = useQuasar()
const { t } = useI18n()

const STATUS_VALUES = ['PENDING', 'APPROVED', 'REJECTED']

const allRequests = ref([])
const loading = ref(false)
// The endpoint lists one status at a time, so changing it re-fetches instead of filtering locally
const filterStatus = ref('PENDING')

// The admin endpoint returns the whole list, so searching, sorting and paging happen here
const { rows, pagination, applyFilters, onRequest, onSearch } = useClientTable({
  source: allRequests,
  searchFields: ['customerEmail', 'customerFullName', 'namaPelanggan', 'nopol', 'currentOwnerName'],
  pagination: { sortBy: 'createdAt', descending: true, rowsPerPage: 10 }
})

const columns = computed(() => [
  { name: 'customerEmail', label: t('pages.vehicleClaimRequestsPage.customerColumn'), field: 'customerEmail', align: 'left', sortable: true },
  { name: 'namaPelanggan', label: t('pages.vehicleClaimRequestsPage.pelangganColumn'), field: 'namaPelanggan', align: 'left', sortable: true },
  { name: 'nopol', label: t('pages.vehicleClaimRequestsPage.plateColumn'), field: 'nopol', align: 'left', sortable: true },
  { name: 'currentOwnerName', label: t('pages.vehicleClaimRequestsPage.currentOwnerColumn'), field: 'currentOwnerName', align: 'left', sortable: true },
  { name: 'createdAt', label: t('pages.vehicleClaimRequestsPage.requestedColumn'), field: 'createdAt', align: 'left', sortable: true,
    format: (v) => v ? new Date(v).toLocaleString() : '' },
  { name: 'status', label: t('pages.vehicleClaimRequestsPage.statusColumn'), field: 'status', align: 'center', sortable: true },
  { name: 'actions', label: '', field: 'actions', align: 'right' }
])

const statusOptions = computed(() =>
  STATUS_VALUES.map(value => ({ value, label: t(`pages.vehicleClaimRequestsPage.statuses.${value}`) }))
)

const statusLabel = (status) => (STATUS_VALUES.includes(status) ? t(`pages.vehicleClaimRequestsPage.statuses.${status}`) : status)

const statusColor = (status) => ({ PENDING: 'orange', APPROVED: 'positive', REJECTED: 'negative' })[status] || 'grey'

watch(filterStatus, () => {
  pagination.value.page = 1
  load()
})

onMounted(load)

async function load() {
  loading.value = true
  try {
    const response = await api.get('/api/pazaauto/vehicle-claim-requests', { params: { status: filterStatus.value } })
    allRequests.value = response.data?.data || []
    applyFilters()
  } catch (e) {
    $q.notify({ type: 'negative', message: t('pages.vehicleClaimRequestsPage.fetchFailed'), caption: e.response?.data?.message || e.message })
  } finally {
    loading.value = false
  }
}

async function approve(row) {
  try {
    await api.post(`/api/pazaauto/vehicle-claim-requests/${row.id}/approve`)
    $q.notify({ type: 'positive', message: t('pages.vehicleClaimRequestsPage.notifyApproved') })
    await load()
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || t('pages.vehicleClaimRequestsPage.approveFailed') })
  }
}

async function reject(row) {
  try {
    await api.post(`/api/pazaauto/vehicle-claim-requests/${row.id}/reject`, {})
    $q.notify({ type: 'info', message: t('pages.vehicleClaimRequestsPage.notifyRejected') })
    await load()
  } catch (e) {
    $q.notify({ type: 'negative', message: e.response?.data?.error || t('pages.vehicleClaimRequestsPage.rejectFailed') })
  }
}
</script>
