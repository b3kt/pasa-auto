<template>
  <q-page padding>
    <ResponsiveFormPanel
      v-model="showDialog"
      v-model:splitter-model="splitterModel"
      :limits="[50, 100]"
      splitter-style="height: calc(100vh - 100px)"
    >
      <template v-slot:before>
        <GenericTable :rows="rows" :columns="columns" :loading="loading" :pagination="pagination"
                      @update:pagination="pagination = $event" @request="onRequest" @search="onSearch"
                      :on-create="openCreateDialog"
                      :on-edit="openEditDialog" v-model:search-value="searchText" ref="tableRef">
            <template v-slot:title>
              <div class="text-h6 q-mb-md">{{ $t('pages.barangPage.title') }}</div>
          </template>
          <template v-slot:search-append>
            <q-btn round dense flat icon="qr_code_scanner" @click="openScanDialog('search')"/>
          </template>
          <template v-slot:toolbar-filters>
            <div class="col">
              <q-select v-model="filterStatus" multiple :options="statusOptions" :label="$t('availability')" dense
                        options-dense flat outlined/>
            </div>
          </template>

          <template v-slot:body-cell-active="props">
              <q-badge :color="props.row.active ? 'green' : 'red'">
                {{ props.row.active ? $t('active') : $t('inactive') }}
              </q-badge>
          </template>

          <template v-slot:body-cell-hargaJual="props">
              {{ formatCurrency(props.row.hargaJual) }}
          </template>

          <template v-slot:body-cell-hargaBeli="props">
              {{ formatCurrency(props.row.hargaBeli) }}
          </template>
        </GenericTable>
      </template>

      <template v-slot:after>
        <div class="q-pa-md scroll" style="height: 100%">
          <div class="row items-center q-mb-md">
            <div class="text-h6 q-mb-md">{{ isEditMode ? $t('pages.barangPage.editTitle') : $t('pages.barangPage.createLabel') }}</div>
            <q-space/>
            <q-btn v-if="isEditMode" flat round dense icon="add" @click="openCreateDialog">
              <q-tooltip>{{ $t('new') }}</q-tooltip>
            </q-btn>
          </div>
          <q-form @submit="handleSave" id="barang-form" class="q-gutter-md">
            <q-input v-model="formData.namaBarang" :label="$t('pages.barangPage.nameLabel')" outlined dense
                     :rules="[val => !!val || $t('pages.barangPage.nameRequired')]" hide-bottom-space/>

            <q-input v-model.number="formData.hargaJual" :label="$t('pages.barangPage.sellPriceLabel')" outlined dense type="number" step="0.01"
                     prefix="Rp"/>
            <q-input v-model.number="formData.hargaBeli" :label="$t('pages.barangPage.buyPriceLabel')" outlined dense type="number" step="0.01"
                     prefix="Rp"/>

            <q-input v-model.number="formData.stok" :label="$t('pages.barangPage.stockLabel')" outlined dense type="number"/>
            <q-input v-model.number="formData.stokMinimal" :label="$t('pages.barangPage.minStockLabel')" outlined dense type="number"/>

            <q-input v-model="formData.satuan" :label="$t('pages.barangPage.unitLabel')" outlined dense :placeholder="$t('pages.barangPage.unitPlaceholder')"/>

            <q-select v-model="formData.supplierId" :label="$t('pages.barangPage.supplierLabel')" outlined dense :options="filteredSupplierOptions"
                      option-label="namaSupplier" option-value="id" emit-value map-options use-input
                      input-debounce="300"
                      @filter="filterSupplier" :loading="loadingSupplier" clearable>
              <template v-slot:no-option>
                <q-item>
                  <q-item-section class="text-grey">
                    {{ $t('noResults') }}
                  </q-item-section>
                </q-item>
              </template>
            </q-select>

            <q-input v-model="formData.keterangan" :label="$t('notes')" outlined dense type="textarea" rows="3"/>

            <q-checkbox v-model="formData.active" :label="$t('active')"/>

            <div class="row justify-end q-mt-md q-gutter-sm">
              <q-btn v-if="isEditMode" :label="$t('delete')" color="negative" flat @click="confirmDelete(formData)"
                     :loading="deleting"/>
              <q-btn :label="$t('save')" type="submit" color="primary" :loading="saving"
                     :disable="isEditMode && !isDirty(formData)"/>
            </div>
          </q-form>
        </div>
      </template>
    </ResponsiveFormPanel>

    <!-- Scanner Dialog -->
    <q-dialog v-model="showScanDialog" @hide="onScanDialogHide">
      <q-card style="width: 500px; max-width: 80vw;">
        <q-card-section class="row items-center">
          <div class="text-h6">{{ $t('pages.barangPage.scanBarcodeTitle') }}</div>
          <q-space/>
          <q-btn icon="close" flat round dense v-close-popup/>
        </q-card-section>

        <q-card-section class="q-pa-none" style="height: 400px; position: relative;">
          <qrcode-stream @detect="onDetect" @camera-on="onCameraReady" @error="onError" :formats="['ean_13', 'ean_8']">
            <div
              style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: 2px solid red; opacity: 0.5;">
            </div>
            <div v-if="error" class="absolute-full flex flex-center bg-negative text-white text-center q-pa-md">
              <div>
                <div class="q-mb-md">{{ error }}</div>
                <q-btn v-if="showPermissionButton" :label="$t('pages.barangPage.requestPermission')" @click="requestPermission" outline
                       color="white"/>
              </div>
            </div>
          </qrcode-stream>
        </q-card-section>
      </q-card>
    </q-dialog>

    <!-- Delete Confirmation Dialog -->
    <GenericDialog v-model="showDeleteDialog" :title="$t('confirmDeleteTitle')" min-width="400px" position="standard">
      {{ $t('pages.barangPage.confirmDeleteMessage', { item: itemToDelete?.namaBarang }) }}
      <template #actions>
        <q-btn flat :label="$t('cancel')" color="primary" @click="showDeleteDialog = false"/>
        <q-btn flat :label="$t('deleteOnlyButton')" color="negative" @click="deleteItem" :loading="deleting"/>
      </template>
    </GenericDialog>
  </q-page>
</template>

<script setup>
import ResponsiveFormPanel from 'components/ResponsiveFormPanel.vue'
import {ref, computed, onMounted, watch, nextTick} from 'vue'
import {api} from 'boot/axios'
import {useI18n} from 'vue-i18n'
// import { useQuasar } from 'quasar'
import GenericTable from 'components/GenericTable.vue'
import GenericDialog from 'components/GenericDialog.vue'
import {useCrud} from 'src/composables/useCrud'
import {useKeyboardShortcuts} from 'src/composables/useKeyboardShortcuts'
import {QrcodeStream} from 'vue-qrcode-reader'

//const $q = useQuasar()
const { t } = useI18n()

// LocalStorage key for filter persistence
const FILTER_STORAGE_KEY = 'barang_status_filter'

// Load filter from localStorage
const loadFilterFromStorage = () => {
  try {
    const stored = localStorage.getItem(FILTER_STORAGE_KEY)
    return stored ? JSON.parse(stored) : []
  } catch (error) {
    console.error('Failed to load filter from storage:', error)
    return []
  }
}

// Save filter to localStorage
const saveFilterToStorage = (filter) => {
  try {
    localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(filter))
  } catch (error) {
    console.error('Failed to save filter to storage:', error)
  }
}

// Filter State
const searchText = ref('')
const filterStatus = ref(loadFilterFromStorage())
const statusOptions = ref([
  'AVAILABLE',
  'OUT_OF_STOCK'
])

// Use CRUD Composable
const {
  rows,
  loading,
  saving,
  deleting,
  showDialog,
  showDeleteDialog,
  isEditMode,
  itemToDelete,
  pagination,
  fetchData,
  onRequest,
  onSearch,
  saveData,
  confirmDelete,
  deleteItem: baseDeleteItem,
  openCreateDialog: baseOpenCreateDialog,
  openEditDialog: baseOpenEditDialog,
  isDirty
} = useCrud({
  baseApiUrl: '/api/pazaauto/barang',
  enableCache: true
})

const splitterModel = ref(70)
const tableRef = ref(null)

// Override fetchData to include custom filters
const originalFetchData = fetchData
const fetchBarang = async () => {
  const customParams = {}
  if (filterStatus.value && filterStatus.value.length > 0) {
    customParams.statusFilter = filterStatus.value.join(',')
  }
  await originalFetchData(customParams)
}

// Supplier Logic
const loadingSupplier = ref(false)
const supplierOptions = ref([])
const filteredSupplierOptions = ref([])

const fetchSupplier = async () => {
  loadingSupplier.value = true
  try {
    const response = await api.get('/api/pazaauto/supplier')
    if (response.data.success) {
      supplierOptions.value = response.data.data || []
      filteredSupplierOptions.value = supplierOptions.value
    }
  } catch (error) {
    console.error('Failed to fetch suppliers', error)
  } finally {
    loadingSupplier.value = false
  }
}

const filterSupplier = (val, update) => {
  update(() => {
    if (val === '') {
      filteredSupplierOptions.value = supplierOptions.value
    } else {
      const needle = val.toLowerCase()
      filteredSupplierOptions.value = supplierOptions.value.filter(
        v => v.namaSupplier.toLowerCase().includes(needle) > -1
      )
    }
  })
}

// Form Data
const formData = ref({
  id: null,
  kodeBarang: '',
  namaBarang: '',
  hargaJual: null,
  hargaBeli: null,
  stok: null,
  stokMinimal: null,
  satuan: '',
  supplierId: null,
  keterangan: '',
  active: true
})

const resetForm = () => {
  formData.value = {
    id: null,
    kodeBarang: '',
    namaBarang: '',
    hargaJual: null,
    hargaBeli: null,
    stok: null,
    stokMinimal: null,
    satuan: '',
    supplierId: null,
    keterangan: '',
    active: true
  }
}

const deleteItem = async () => {
  const success = await baseDeleteItem()
  if (success) {
    resetForm()
  }
}

const openCreateDialog = () => {
  baseOpenCreateDialog(resetForm)
}

const openEditDialog = (row) => {
  baseOpenEditDialog(row, (r) => {
    formData.value = {...r}
  })
}

const handleSave = async () => {
  const result = await saveData(formData.value)
  if (result) {
    formData.value = {...result}
    if (!isEditMode.value) {
      openEditDialog(result)
      tableRef.value?.selectRowByItem(result)
    }
  }
}

// Keyboard Shortcuts
useKeyboardShortcuts({
  onSave: () => {
    if (!saving.value && !(isEditMode.value && !isDirty(formData.value))) {
      handleSave()
    }
  },
  onDelete: () => {
    if (isEditMode.value && !deleting.value) {
      confirmDelete(formData.value)
    }
  },
  onNew: () => {
    openCreateDialog()
  }
})

// Scanner Logic
const showScanDialog = ref(false)
const scanMode = ref('edit') // 'edit' or 'search'
// const selectedDevice = ref(null)
// const devices = ref([])

const openScanDialog = (mode = 'edit') => {
  scanMode.value = mode
  showScanDialog.value = true
}

const onDetect = (detectedCodes) => {
  if (detectedCodes && detectedCodes.length > 0) {
    const code = detectedCodes[0].rawValue
    console.log(`Code matched = ${code}`)

    if (scanMode.value === 'edit') {
      formData.value.kodeBarang = code
    } else if (scanMode.value === 'search') {
      searchText.value = code
      // Trigger search immediately if needed, but GenericTable watches searchText
    }

    showScanDialog.value = false
  }
}

const error = ref('')
const showPermissionButton = ref(false)

const onCameraReady = async (capabilities) => {
  error.value = ''
  showPermissionButton.value = false
  console.log('Camera ready:', capabilities)
}

const onError = (err) => {
  console.error('QR Code Stream Error:', err)
  if (err.name === 'NotAllowedError') {
    error.value = t('pages.barangPage.cameraDenied')
    showPermissionButton.value = true
  } else if (err.name === 'NotFoundError') {
    error.value = t('pages.barangPage.cameraNotFound')
  } else if (err.name === 'NotSupportedError') {
    error.value = t('pages.barangPage.cameraNotSupported')
  } else if (err.name === 'NotReadableError') {
    error.value = t('pages.barangPage.cameraInUse')
  } else if (err.name === 'OverconstrainedError') {
    error.value = t('pages.barangPage.cameraOverconstrained')
  } else if (err.name === 'StreamApiNotSupportedError') {
    error.value = t('pages.barangPage.cameraStreamNotSupported')
  } else if (err.name === 'InsecureContextError') {
    error.value = t('pages.barangPage.cameraInsecureContext')
  } else {
    error.value = t('pages.barangPage.cameraError', { name: err.name })
  }
}

const requestPermission = async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({video: true})
    if (stream) {
      stream.getTracks().forEach(track => track.stop())
      // Reload the component to retry
      showScanDialog.value = false
      nextTick(() => {
        showScanDialog.value = true
      })
    }
  } catch (err) {
    console.error('Permission request failed', err)
    onError(err)
  }
}

const onScanDialogHide = () => {
  // QrcodeStream handles stopping the camera automatically when destroyed/unmounted
  error.value = ''
  showPermissionButton.value = false
}

// Table Columns
const columns = computed(() => [
  {name: 'namaBarang', required: true, label: t('pages.barangPage.nameColumn'), align: 'left', field: 'namaBarang', sortable: true},
  {name: 'hargaJual', label: t('pages.barangPage.sellPriceColumn'), align: 'right', field: 'hargaJual', sortable: true},
  {name: 'hargaBeli', label: t('pages.barangPage.buyPriceColumn'), align: 'right', field: 'hargaBeli', sortable: true},
  {name: 'stok', label: t('pages.barangPage.stockColumn'), align: 'center', field: 'stok', sortable: true},
  {name: 'active', label: t('status'), align: 'center', field: 'active', sortable: true}
])

const formatCurrency = (value) => {
  if (!value) return 'Rp 0'
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0
  }).format(value)
}

// Watchers
watch(filterStatus, (newVal) => {
  saveFilterToStorage(newVal)
  pagination.value.page = 1
  fetchBarang()
}, {deep: true})

// Lifecycle
onMounted(() => {
  fetchBarang()
  fetchSupplier()
})
</script>

<style lang="sass" scoped>
</style>
