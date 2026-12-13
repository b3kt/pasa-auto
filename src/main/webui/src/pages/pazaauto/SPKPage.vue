<template>
  <q-page padding>
    <ResponsiveFormPanel
      v-model="showDialog"
      v-model:splitter-model="splitterModel"
      :limits="$q.screen.xs ? [100, 100] : [50, 50]"
      splitter-style="height: calc(100vh - 100px)"
    >
      <template v-slot:before>
        <GenericTable :rows="rows" :columns="columns" :loading="loading" :pagination="pagination"
                      @update:pagination="pagination = $event" @request="onRequest" @search="onSearch"
                      :on-create="openCreateDialog"
                      :on-edit="openEditDialog" :create-label="$t('pages.spkPage.createLabel')" ref="tableRef"
                      :search-placeholder="$t('pages.spkPage.searchPlaceholder')">
                        <template v-slot:title>
                          <div class="text-h6 q-mb-md">{{ $t('pages.spkPage.title') }}</div>
                        </template>
          <template v-slot:toolbar-filters>
            <div class="row items-center q-gutter-sm">
              <q-input :model-value="dateRangeText" :label="$t('dateRange')" outlined dense readonly>
                               <template v-slot:append>
                                   <q-icon name="event" class="cursor-pointer">
                                       <q-popup-proxy cover transition-show="scale" transition-hide="scale">
                                           <q-date v-model="dateRange" range>
                                               <div class="row items-center justify-end q-gutter-sm">
                                                   <q-btn :label="$t('clear')" color="primary" flat @click="clearDateRange" />
                                                   <q-btn :label="$t('ok')" color="primary" flat v-close-popup />
                                               </div>
                                           </q-date>
                                       </q-popup-proxy>
                                   </q-icon>
                               </template>
                           </q-input>
            </div>
          </template>
          <template v-slot:body-cell-statusSpk="props">
            <q-badge :color="getStatusColor(props.row.statusSpk)">
              {{ props.row.statusSpk || 'N/A' }}
            </q-badge>
          </template>
        </GenericTable>
      </template>

      <template v-slot:after>

        <div class="q-pa-md scroll" style="height: 100%">
          <div class="row items-center q-mb-md">
            <div class="text-h6 q-mb-md">{{ isEditMode ? $t('pages.spkPage.editTitle') : $t('pages.spkPage.createTitle') }}</div>
            <q-space/>
            <q-btn flat round dense icon="add" @click="openCreateDialog">
              <q-tooltip>{{ $t('new') }}</q-tooltip>
            </q-btn>
          </div>
          <q-form @submit="handleSave" id="karyawan-form" class="q-gutter-md">
            <q-card flat bordered>
              <q-card-section class="row" :horizontal="$q.screen.gt.md">
                <q-card-section class="col-12 col-lg-6 q-col-gutter-md">
                  <div>
                    <span class="text-caption text-bold">{{ $t('pages.spkPage.spkInfoTitle') }}</span>
                  </div>
                  <q-input v-model="formData.tanggalJamSpk" :label="$t('pages.spkPage.tanggalLabel')" outlined dense
                           placeholder="YYYY-MM-DD HH:mm:ss"/>
                  <q-input v-model="formData.noSpk" :label="$t('pages.spkPage.noSpk')" outlined dense/>
                  <q-input v-model.number="formData.noAntrian" :label="$t('pages.spkPage.noAntrian')" outlined dense type="number"
                           :disable="(formData.statusSpk === 'SELESAI' || formData.statusSpk === 'BATAL')"/>

                  <q-select v-model="formData.nopol" :label="$t('pages.spkPage.nopolLabel')" outlined dense
                            :options="filteredVehicleOptions"
                            :option-label="constructNopolOptions" option-value="nopol" emit-value map-options use-input
                            input-debounce="300" @filter="filterVehicleOptions" @update:model-value="onNopolChange"
                            :loading="loadingPelanggan" :disable="(formData.statusSpk !== 'OPEN')"
                            new-value-mode="add-unique"
                            :rules="[val => !!val || $t('pages.spkPage.nopolRequired')]"
                            hide-bottom-space>
                    <template v-slot:option="scope">
                      <q-item v-bind="scope.itemProps" class="row">
                        <q-item-section class="col">
                          <q-item-label>{{ scope.opt.nopol }}</q-item-label>
                        </q-item-section>
                        <q-item-section class="col">
                          <q-item-label>
                            {{ scope.opt.namaPelanggan }}
                          </q-item-label>
                        </q-item-section>

                        <q-item-section class="col">
                          {{ scope.opt.merk }} {{ scope.opt.jenis }}
                        </q-item-section>
                      </q-item>
                    </template>
                    <template v-slot:no-option>
                      <q-item>
                        <q-item-section class="text-grey">
                          {{ $t('noResults') }}
                        </q-item-section>
                      </q-item>
                    </template>
                  </q-select>

                  <q-select v-model="selectedMekaniks" :label="$t('pages.spkPage.selectMechanicLabel')" outlined dense multiple
                            :options="karyawanOptions" option-label="namaKaryawan" option-value="id" use-chips use-input
                            input-debounce="300" @filter="filterKaryawan" :loading="loadingKaryawan"
                            :disable="!isEditable"
                            emit-value map-options>
                    <template v-slot:option="{ itemProps, opt }">
                      <q-item v-bind="itemProps">
                        <q-item-section side>
                          <q-checkbox :model-value="isSelected(opt.id)" @update:model-value="toggleMechanic(opt)"/>
                        </q-item-section>
                        <q-item-section @click.stop>
                          <q-item-label>{{ opt.namaKaryawan }}</q-item-label>
                        </q-item-section>
                        <q-item-section @click.stop side v-if="isSelected(opt.id)">
                          <q-select :model-value="getMekanikTugas(opt.id)"
                                    @update:model-value="setMekanikTugas(opt.id, $event)"
                                    :options="['Utama', 'Pembantu']"
                                    dense
                                    outlined style="min-width: 120px"/>
                        </q-item-section>
                      </q-item>
                    </template>
                  </q-select>
                  <q-input v-model.number="formData.km" label="KM" outlined dense type="number"
                           :rules="[val => !!val || $t('pages.spkPage.kmRequired')]" :disable="!isEditable"
                           hide-bottom-space/>
                  <q-input v-model="formData.keterangan" :label="$t('notes')" outlined dense type="textarea" rows="2"
                           :disable="!isEditable" autogrow/>
                </q-card-section>
                <q-card-section>
                  <SPKCustomerInfo
                    :key="formData.id"
                    v-model:namaPelanggan="formData.namaPelanggan"
                    v-model:alamat="formData.alamat"
                    v-model:merk="formData.merk"
                    v-model:jenis="formData.jenis"
                    :nopol="formData.nopol"
                    :isNewCustomer="isNewCustomer"
                    :merkOptions="merkOptions"
                    :filteredJenisOptions="filteredJenisOptions"
                    :loadingMerk="loadingMerk"
                    :loadingJenis="loadingJenis"
                    @filter:merk="filterMerk"
                    @filter:jenis="filterJenis"
                    @check:vehicle="checkAndShowVehicleDialog"
                    @pelanggan-updated="handlePelangganUpdated"
                  />
                </q-card-section>
              </q-card-section>
            </q-card>


            <!-- Split Layout for Jasa and Barang -->
            <SPKDetailsEditor
              v-model:details="formData.details"
              :allJasaOptions="allJasaOptions"
              :allBarangOptions="allBarangOptions"
              :canEdit="isEditable || (formData.statusSpk !== 'SELESAI' && formData.statusSpk !== 'BATAL')"
              :noSpk="formData.noSpk"
              @update-master-jasa="handleUpdateMasterJasa"
              @update-master-barang="handleUpdateMasterBarang"
            />

            <div class="row justify-end q-gutter-sm">
              <div v-if="formData.statusSpk === 'SELESAI'">
                <q-btn :label="$t('print')" type="button" @click="printSpk" style="width: 100px;"
                       :loading="saving" class="q-mr-sm"/>
              </div>
              <div v-if="formData.statusSpk === 'PROSES'">
                <q-btn :label="$t('print')" type="button" @click="printSpk" style="width: 100px;"
                       :loading="saving" class="q-mr-sm"/>
                <q-btn :label="$t('pages.spkPage.finish')" type="button" color="green" @click="finishProcess" style="width: 100px;"
                       :loading="saving"/>
              </div>
              <div v-if="isEditMode && formData.statusSpk === 'OPEN'">
                <q-btn :label="$t('pages.spkPage.startProcessButton')" type="button" color="green" @click="startProcess" :loading="saving"/>
              </div>
              <q-space/>
              <q-btn v-if="isEditMode && formData.statusSpk === 'OPEN'"
                     :label="$t('delete')" color="negative" flat @click="confirmDelete(formData)" :loading="deleting"/>
              <q-btn :label="$t('save')" type="submit" color="primary" :loading="saving"
                     v-if="formData.statusSpk != 'SELESAI' && formData.statusSpk != 'BATAL'"
                     :disable="isEditMode && !isDirty(formData)"/>

            </div>
          </q-form>
        </div>
      </template>
    </ResponsiveFormPanel>

    <!-- Delete Confirmation Dialog -->
    <GenericDialog v-model="showDeleteDialog" :title="$t('confirmDeleteTitle')" min-width="400px" position="standard">
      {{ $t('pages.spkPage.confirmDeleteMessage', { noSpk: itemToDelete?.noSpk }) }}
      <template #actions>
        <q-btn flat :label="$t('cancel')" color="primary" @click="showDeleteDialog = false"/>
        <q-btn flat :label="$t('deleteOnlyButton')" color="negative" @click="deleteSpk" :loading="deleting"/>
      </template>
    </GenericDialog>

    <!-- Print Preview Dialog -->
    <GenericDialog v-model="showPrintDialog" :title="$t('pages.spkPage.printPreviewTitle')" min-width="800px" max-width="90vw">
      <div class="q-pa-sm" style="height: 70vh; width: 100%;">
        <iframe :srcdoc="printPreviewContent" sandbox="" style="width: 100%; height: 100%; border: 1px solid #ccc;"></iframe>
      </div>
      <template #actions>
        <q-btn flat :label="$t('close')" color="primary" @click="showPrintDialog = false" />
        <q-btn :label="$t('print')" icon="print" color="secondary" @click="confirmPrint" />
      </template>
    </GenericDialog>

    <!-- Payment Dialog -->
    <GenericDialog v-model="showPaymentDialog" :title="$t('pages.spkPage.paymentConfirmationTitle')" min-width="500px">
      <div class="q-pa-md">
        <div class="row q-col-gutter-md">
          <div class="col-12">
            <q-input v-model="paymentData.noPenjualan" :label="$t('pages.spkPage.noPenjualanLabel')" outlined dense readonly />
          </div>
          <div class="col-12">
            <q-field :label="$t('pages.spkPage.subtotalLabel')" outlined dense stack-label>
              <template v-slot:control>
                <div class="self-center full-width no-outline" tabindex="0">{{ formatCurrency(grandTotal) }}</div>
              </template>
            </q-field>
          </div>
          <div class="col-12">
            <q-input v-model.number="paymentData.discount" :label="$t('pages.spkPage.diskonLabel')" outlined dense type="number"
                     prefix="Rp" @update:model-value="calculateKembalian" />
          </div>
          <div class="col-12">
            <q-field :label="$t('pages.spkPage.totalToPayLabel')" outlined dense stack-label class="text-bold text-primary">
              <template v-slot:control>
                <div class="self-center full-width no-outline" tabindex="0">{{ formatCurrency(totalToPay) }}</div>
              </template>
            </q-field>
          </div>
          <div class="col-12">
            <q-select v-model="paymentData.metodePembayaran" :options="['CASH', 'TRANSFER', 'DEBIT', 'KREDIT']"
                      :label="$t('pages.spkPage.paymentMethodLabel')" outlined dense />
          </div>
          <div class="col-12">
            <q-input v-model.number="paymentData.uangDibayar" :label="$t('pages.spkPage.uangDibayarLabel')" outlined dense type="number"
                     prefix="Rp" @update:model-value="calculateKembalian" autofocus
                     :rules="[val => val >= totalToPay || $t('pages.spkPage.uangDibayarInvalid')]" />
          </div>
          <div class="col-12">
            <q-input v-model="paymentData.kembalian" :label="$t('pages.spkPage.kembalianLabel')" outlined dense readonly
                     :model-value="formatCurrency(paymentData.kembalian)" stack-label />
          </div>
        </div>
      </div>
      <template #actions>
        <q-btn flat :label="$t('components.spkDetailsEditor.cancelButton')" color="primary" @click="showPaymentDialog = false" />
        <q-btn :label="$t('pages.spkPage.confirmFinishButton')" color="green" @click="confirmPayment" :loading="saving" />
      </template>
    </GenericDialog>

    <!-- Vehicle Confirmation Dialog -->
    <GenericDialog v-model="showVehicleDialog" :title="$t('pages.spkPage.addNewVehicleTitle')" min-width="500px">
      <div class="q-pa-md">
        <p class="text-body1 q-mb-md">
          {{ $t('pages.spkPage.vehicleNotFoundMessage', { merk: newVehicleData.merk, jenis: newVehicleData.jenis }) }}
        </p>
        <p class="text-body2 q-mb-lg">
          {{ $t('pages.spkPage.vehicleAddPrompt') }}
        </p>

        <div class="row q-col-gutter-md">
          <div class="col-12">
            <q-input v-model="newVehicleData.merk" :label="$t('components.spkCustomerInfo.merk')" outlined dense readonly />
          </div>
          <div class="col-12">
            <q-input v-model="newVehicleData.jenis" :label="$t('components.spkCustomerInfo.jenisLabel')" outlined dense readonly />
          </div>
          <div class="col-12">
            <q-input v-model="newVehicleData.keterangan" :label="$t('notes')" outlined dense type="textarea" rows="3" />
          </div>
        </div>
      </div>
      <template #actions>
        <q-btn flat :label="$t('no')" color="primary" @click="showVehicleDialog = false" />
        <q-btn :label="$t('pages.spkPage.confirmAddVehicleButton')" color="green" @click="confirmAddVehicle" :loading="saving" />
      </template>
    </GenericDialog>
  </q-page>
</template>

<script setup>
import ResponsiveFormPanel from 'components/ResponsiveFormPanel.vue'
import { ref, onMounted, watch, computed, nextTick, onBeforeUnmount } from 'vue'
import { api } from 'boot/axios'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import GenericDialog from 'components/GenericDialog.vue'
import { useKeyboardShortcuts } from 'src/composables/useKeyboardShortcuts'
import { useDateFilter } from 'src/composables/useDateFilter'
import GenericTable from "components/GenericTable.vue";
import SPKDetailsEditor from 'components/SPKDetailsEditor.vue'
import SPKCustomerInfo from 'components/SPKCustomerInfo.vue'
import renderFaktur from 'assets/template/faktur.template?compiled'

const $q = useQuasar()
const { t } = useI18n()

// LocalStorage key for filter persistence
const FILTER_STORAGE_KEY = 'spk_status_filter'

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

// State
const splitterModel = $q.screen.xs ? ref(100) : ref(50)
const loading = ref(false)
const saving = ref(false)
const deleting = ref(false)
const loadingPelanggan = ref(false)
const loadingKaryawan = ref(false)
const isNewCustomer = ref(false)
const searchText = ref('')
const filterStatus = ref(loadFilterFromStorage())
const filterToday = ref(false)
const { dateRange, dateRangeText, clearDateRange } = useDateFilter('spk')
const rows = ref([])
const vehicleOptions = ref([])
const filteredVehicleOptions = ref([])
const karyawanOptions = ref([])
const selectedMekaniks = ref([])  // Array of { id, namaKaryawan, tugas }
const showDialog = ref(false)
const showDeleteDialog = ref(false)
const showPaymentDialog = ref(false)
const isEditMode = ref(false)
const itemToDelete = ref(null)
const isEditable = ref(false)
const initialData = ref(null)
const tableRef = ref(null)
const showPrintDialog = ref(false)
const printPreviewContent = ref('')
const showVehicleDialog = ref(false)
const newVehicleData = ref({
  merk: '',
  jenis: '',
  keterangan: ''
})
const isDirty = (current) => {
  if (!initialData.value) return true
  return JSON.stringify(current) !== JSON.stringify(initialData.value)
}

// Payment dialog state
const paymentData = ref({
  uangDibayar: 0,
  kembalian: 0,
  metodePembayaran: 'CASH',
  discount: 0
})

// Detail SPK State
const allJasaOptions = ref([])
const allBarangOptions = ref([])

// Vehicle dropdown state
const merkOptions = ref([])
const allJenisOptions = ref([])
const filteredJenisOptions = ref([])
const loadingMerk = ref(false)
const loadingJenis = ref(false)

// Computed
const jasaRows = computed(() => {
  if (!formData.value.details) return []
  return formData.value.details
    .filter(d => d.jasaId)
    .map(d => {
      const jasa = allJasaOptions.value.find(j => j.id === d.jasaId)
      const harga = d.harga !== undefined && d.harga !== null ? d.harga : (jasa ? jasa.hargaJasa : 0)
      const namaItem = jasa ? jasa.namaJasa : d.namaItem || 'Unknown Service'
      return {...d, harga, namaItem}
    })
})

const barangRows = computed(() => {
  if (!formData.value.details) return []
  return formData.value.details
    .filter(d => d.sparepartId)
    .map(d => {
      const barang = allBarangOptions.value.find(b => b.id === d.sparepartId)
      const harga = d.harga !== undefined && d.harga !== null ? d.harga : (barang ? barang.hargaJual : 0)
      const namaItem = barang ? barang.namaBarang : d.namaItem || 'Unknown Part'
      return {...d, harga, namaItem}
    })
})

const subtotalJasa = computed(() => {
  return jasaRows.value.reduce((sum, row) => sum + (row.harga * row.jumlah), 0)
})

const subtotalBarang = computed(() => {
  return barangRows.value.reduce((sum, row) => sum + (row.harga * row.jumlah), 0)
})

const grandTotal = computed(() => subtotalJasa.value + subtotalBarang.value)

const totalToPay = computed(() => {
  const total = grandTotal.value - (paymentData.value.discount || 0)
  return total < 0 ? 0 : total
})

const pagination = ref({
  sortBy: "noSpk",
  descending: true,
  page: 1,
  rowsPerPage: 10,
  rowsNumber: 0
})

// Form data
const formData = ref({
  id: null,
  noSpk: '',
  noAntrian: null,
  tanggalJamSpk: '',
  nopol: '',
  namaKaryawan: '',
  km: null,
  statusSpk: 'OPEN',
  diskon: null,
  keluhan: '',
  keterangan: '',
  kmSaatIni: null,
  ppn: null,
  status: '',
  csId: null,
  mekanikId: null,
  mekanikList: null,
  // Customer info fields
  pelangganId: null,
  namaPelanggan: '',
  alamat: '',
  merk: '',
  jenis: '',
  // Details
  details: [],
  startProcess: false
})

// Table columns
const columns = computed(() => [
  {
    name: 'statusSpk',
    label: t('status'),
    align: 'center',
    field: 'statusSpk',
    sortable: true
  },
  {
    name: 'noSpk',
    required: true,
    label: t('pages.spkPage.noSpk'),
    align: 'left',
    field: 'noSpk',
    sortable: true
  },
  {
    name: 'noAntrian',
    label: t('pages.spkPage.noAntrian'),
    align: 'center',
    field: 'noAntrian',
    sortable: true
  },
  {
    name: 'namaPelanggan',
    label: t('pages.spkPage.pelangganColumn'),
    align: 'left',
    field: 'namaPelanggan',
    sortable: true
  },
  {
    name: 'nopol',
    label: t('pages.spkPage.nopolColumn'),
    align: 'left',
    field: 'nopol',
    sortable: true
  },
  {
    name: 'km',
    label: t('pages.spkPage.kmColumn'),
    align: 'center',
    field: 'km',
    sortable: true
  },
  {
    name: 'tanggalJamSpk',
    label: t('pages.spkPage.tanggalJamColumn'),
    align: 'left',
    field: 'tanggalJamSpk',
    sortable: true
  },
  {
    name: 'startedAt',
    label: t('pages.spkPage.mulaiColumn'),
    align: 'left',
    field: 'startedAt',
    sortable: true
  },
  {
    name: 'finishedAt',
    label: t('pages.spkPage.finish'),
    align: 'left',
    field: 'finishedAt',
    sortable: true
  },

  {
    name: 'namaKaryawan',
    label: t('pages.spkPage.mekanikColumn'),
    align: 'left',
    field: 'namaKaryawan',
    sortable: true
  }
])


const fetchSpk = async (paginationData = pagination.value) => {
  loading.value = true
  try {
    const params = {
      page: paginationData.page,
      rowsPerPage: paginationData.rowsPerPage
    }

    // Add sorting if specified
    if (paginationData.sortBy) {
      params.sortBy = paginationData.sortBy
      params.descending = paginationData.descending
    }

    // Add search if specified
    if (searchText.value) {
      params.search = searchText.value
    }

    // Add status filter - always filter for OPEN status
    params.statusFilter = 'OPEN'

    // Add today filter if checked
    if (filterToday.value) {
      params.filterToday = true
    }

    // Add date range filter
    if (dateRange.value?.from) {
      // Quasar returns YYYY/MM/DD format by default. Backend needs YYYY-MM-DD.
      params.startDate = dateRange.value.from.replace(/\//g, '-')
    }
    if (dateRange.value?.to) {
      params.endDate = dateRange.value.to.replace(/\//g, '-')
    }

    const response = await api.get('/api/pazaauto/spk/paginated', {params})
    if (response.data.success) {
      const pageData = response.data.data
      rows.value = pageData.rows || []
      pagination.value.rowsNumber = pageData.rowsNumber
      pagination.value.page = pageData.page
      pagination.value.rowsPerPage = pageData.rowsPerPage
    }
  } catch (error) {
    $q.notify({
      type: 'negative',
      message: t('pages.spkPage.fetchSpkFailed'),
      caption: error.response?.data?.message || error.message
    })
  } finally {
    loading.value = false
  }
}

const fetchNextSpkNumber = async () => {
  try {
    const response = await api.get('/api/pazaauto/spk/get-next-spk-number')
    if (response.data.success) {
      formData.value.noSpk = response.data.data
    }
  } catch (error) {
    $q.notify({
      type: 'negative',
      message: t('pages.spkPage.fetchSpkFailed'),
      caption: error.response?.data?.message || error.message
    })
  }
}

const fetchVehicleOptions = async () => {
  loadingPelanggan.value = true
  try {
    const response = await api.get('/api/pazaauto/vehicles/options')
    if (response.data.success) {
      vehicleOptions.value = response.data.data || []
      filteredVehicleOptions.value = vehicleOptions.value
    }
  } catch (error) {
    $q.notify({
      type: 'negative',
      message: t('pages.spkPage.fetchPelangganFailed'),
      caption: error.response?.data?.message || error.message
    })
  } finally {
    loadingPelanggan.value = false
  }
}

const filterVehicleOptions = (val, update) => {
  update(() => {
    if (val === '') {
      filteredVehicleOptions.value = vehicleOptions.value
    } else {
      const needle = val.toLowerCase()
      filteredVehicleOptions.value = vehicleOptions.value.filter(
        v => (v.nopol && v.nopol.toLowerCase().indexOf(needle) > -1) ||
             (v.namaPelanggan && v.namaPelanggan.toLowerCase().indexOf(needle) > -1) ||
             (v.merk && v.merk.toLowerCase().indexOf(needle) > -1) ||
             (v.jenis && v.jenis.toLowerCase().indexOf(needle) > -1)
      )
    }
  })
}

// The customer fields below belong to whichever nopol is currently selected, so they must be
// dropped the moment the plate changes - otherwise the old customer's id/name would be saved
// against the new vehicle's SPK.
const resetPelangganData = () => {
  formData.value.pelangganId = null
  formData.value.namaPelanggan = ''
  formData.value.alamat = ''
  formData.value.merk = ''
  formData.value.jenis = ''
}

const onNopolChange = async (nopol, { reset = true } = {}) => {
  // Only a user-initiated plate change should drop the current customer link; loading an
  // existing SPK keeps whatever pelangganId was persisted with it.
  if (reset) {
    resetPelangganData()
  }

  if (!nopol) {
    isNewCustomer.value = false
    return
  }

  // Vehicle list comes from tb_pelanggan_kendaraan (current ownership)
  const existingVehicle = vehicleOptions.value.find(v => v.nopol === nopol)

  if (existingVehicle) {
    // Existing vehicle - fill from the ownership row and make fields readonly
    isNewCustomer.value = false
    if (reset) {
      formData.value.pelangganId = existingVehicle.pelangganId ?? null
    }
    formData.value.namaPelanggan = existingVehicle.namaPelanggan || ''
    formData.value.alamat = existingVehicle.alamat || ''
    formData.value.merk = existingVehicle.merk || ''
    formData.value.jenis = existingVehicle.jenis || ''
    return
  }

  // Not in the vehicle list (options not loaded yet, or nopol missing from the
  // ownership table) - ask the backend before treating it as a new customer.
  try {
    const response = await api.get(`/api/pazaauto/pelanggan/by-nopol/${nopol}`)
    if (response.data.success && response.data.data) {
      const pelanggan = response.data.data
      isNewCustomer.value = false
      if (reset) {
        formData.value.pelangganId = pelanggan.id ?? null
      }
      formData.value.namaPelanggan = pelanggan.namaPelanggan || ''
      formData.value.alamat = pelanggan.alamat || ''
      formData.value.merk = pelanggan.merk || ''
      formData.value.jenis = pelanggan.jenis || ''
      return
    }
  } catch (error) {
    $q.notify({
      type: 'negative',
      message: t('pages.spkPage.fetchPelangganDetailsFailed'),
      caption: error.response?.data?.message || error.message
    })
  }

  // New customer - fields stay cleared (reset above) and become editable
  isNewCustomer.value = true
  $q.notify({
    type: 'info',
    message: t('pages.spkPage.newCustomerInfo'),
    timeout: 2000
  })
}

const fetchKaryawan = async () => {
  loadingKaryawan.value = true
  try {
    const response = await api.get('/api/pazaauto/karyawan')
    if (response.data.success) {
      karyawanOptions.value = response.data.data || []
    }
  } catch (error) {
    $q.notify({
      type: 'negative',
      message: t('pages.spkPage.fetchKaryawanFailed'),
      caption: error.response?.data?.message || error.message
    })
  } finally {
    loadingKaryawan.value = false
  }
}

const filterKaryawan = (val, update) => {
  update(() => {
    if (!val) {
      // Don't filter, let q-select handle it
      return
    }
  })
}

const isSelected = (id) => {
  return selectedMekaniks.value.some(m => m.id === id)
}

const toggleMechanic = (mechanic) => {
  const index = selectedMekaniks.value.findIndex(m => m.id === mechanic.id)
  if (index > -1) {
    // Remove
    selectedMekaniks.value.splice(index, 1)
  } else {
    // Add with default tugas
    selectedMekaniks.value.push({
      id: mechanic.id,
      namaKaryawan: mechanic.namaKaryawan,
      tugas: 'Utama'
    })
  }
}

const getMekanikTugas = (id) => {
  const mechanic = selectedMekaniks.value.find(m => m.id === id)
  return mechanic?.tugas || 'Utama'
}

const setMekanikTugas = (id, tugas) => {
  const mechanic = selectedMekaniks.value.find(m => m.id === id)
  if (mechanic) {
    mechanic.tugas = tugas
  }
}

const onRequest = (props) => {
  const {page, rowsPerPage, sortBy, descending} = props.pagination
  pagination.value.page = page
  pagination.value.rowsPerPage = rowsPerPage
  pagination.value.sortBy = sortBy
  pagination.value.descending = descending
  fetchSpk(pagination.value)
}

const onSearch = (val) => {
  searchText.value = val
  pagination.value.page = 1
  fetchSpk()
}


const openCreateDialog = async () => {
  isEditMode.value = false
  isEditable.value = true
  resetForm()
  initNoSpk()
  initialData.value = null
  showDialog.value = true
  // Fetch options for inline add and vehicle dropdowns
  await Promise.all([fetchJasa(), fetchBarang(), fetchMerkOptions(), fetchJenisOptions()])
}

const openEditDialog = async (row) => {
  isEditMode.value = true

  // Clear any pending inline editing state when switching to a different row
  if (formData.value.id && formData.value.id !== row.id) {
    // Reset inline editing state by forcing SPKCustomerInfo to clear
    isNewCustomer.value = false
  }

  // Fetch options first so we can map prices and populate vehicle dropdowns
  await Promise.all([fetchJasa(), fetchBarang(), fetchMerkOptions(), fetchJenisOptions()])

  // Fetch full details including details list
  try {
    const response = await api.get(`/api/pazaauto/spk/${row.id}`)
    if (response.data.success) {
      formData.value = response.data.data
      // Ensure details is an array
      if (!formData.value.details) {
        formData.value.details = []
      }

      // If SPK status is SELESAI, fetch the corresponding penjualan record to get discount
      if (formData.value.statusSpk === 'SELESAI') {
        try {
          const pResponse = await api.get(`/api/pazaauto/penjualan/F${formData.value.noSpk}`)
          if (pResponse.data.success && pResponse.data.data) {
            formData.value.discount = pResponse.data.data.discount
          }
        } catch (pe) {
          console.error('Failed to fetch penjualan details for completed SPK', pe)
        }
      }
    } else {
      formData.value = {...row, details: []}
    }
  } catch (error) {
    console.error('Failed to fetch SPK details', error)
    formData.value = {...row, details: []}
  }

  onNopolChange(formData.value.nopol, { reset: false })

  // Parse mekanikList (now it's an array from backend)
  if (formData.value.mekanikList && Array.isArray(formData.value.mekanikList)) {
    selectedMekaniks.value = formData.value.mekanikList.map(m => {
      const karyawan = karyawanOptions.value.find(k => k.id === m.id)
      return {
        id: m.id,
        namaKaryawan: karyawan?.namaKaryawan || `ID: ${m.id}`,
        tugas: m.tugas
      }
    })
  } else {
    selectedMekaniks.value = []
  }

  isEditable.value = formData.value.statusSpk === 'OPEN' || formData.value.statusSpk === 'PROSES'
  initialData.value = JSON.parse(JSON.stringify(formData.value))
  showDialog.value = true
}

const closeDialog = () => {
  showDialog.value = false
  isNewCustomer.value = false
  selectedMekaniks.value = []
  resetForm()
}

const resetForm = () => {
  formData.value = {
    id: null,
    noSpk: '',
    noAntrian: null,
    tanggalJamSpk: '',
    nopol: '',
    namaKaryawan: '',
    km: null,
    statusSpk: 'OPEN',
    diskon: null,
    keluhan: '',
    keterangan: '',
    kmSaatIni: null,
    ppn: null,
    status: '',
    csId: null,
    mekanikId: null,
    // Customer info fields
    pelangganId: null,
    namaPelanggan: '',
    alamat: '',
    merk: '',
    jenis: '',
    details: []
  }
}

const initNoSpk = () => {
  const offsetMs = 7 * 60 * 60 * 1000;
  const gmt7 = new Date(new Date().getTime() + offsetMs);
  const gmt7Iso = gmt7.toISOString().replace("T", " ").replace("Z", "").substring(0, 16);
  formData.value.tanggalJamSpk = gmt7Iso;
  fetchNextSpkNumber()
}

const startProcess = () => {
  formData.value.statusSpk = 'PROSES'
  formData.value.startedAt = new Date().toISOString()
  saveSpk()
}

const printSpk = async () => {
  // Use currently open SPK data to construct the print DTO
  // Or fetch from backend if preferred, but since we have it here:
  const data = {
    noPenjualan: formData.value.noSpk, // For SPK we use noSpk as noPenjualan in template
    tanggal: formData.value.tanggalJamSpk,
    noSpk: formData.value.noSpk,
    namaPelanggan: formData.value.namaPelanggan,
    alamatPelanggan: formData.value.alamat,
    nopol: formData.value.nopol,
    merk: formData.value.merk,
    model: formData.value.jenis,
    km: formData.value.km,
    namaMekanik: selectedMekaniks.value.map(m => m.namaKaryawan).join(', '),
    subTotal: grandTotal.value,
    diskon: formData.value.discount || 0,
    ppn: formData.value.ppn || 0,
    grandTotal: grandTotal.value - (formData.value.discount || 0),
    uangDibayar: 0,
    kembalian: 0,
    keterangan: formData.value.keterangan,
    items: [
      ...jasaRows.value.map(j => ({
        nama: j.namaItem,
        qty: j.jumlah,
        harga: j.harga,
        subTotal: j.harga * j.jumlah,
        type: 'JASA'
      })),
      ...barangRows.value.map(b => ({
        nama: b.namaItem,
        qty: b.jumlah,
        harga: b.harga,
        subTotal: b.harga * b.jumlah,
        type: 'BARANG'
      }))
    ]
  }

  // Render template
  printPreviewContent.value = renderFaktur(data, formatCurrency, formatNumber)
  showPrintDialog.value = true
}

const confirmPrint = () => {
  let iframe = document.getElementById('print-iframe')
  if (iframe) {
    document.body.removeChild(iframe)
  }

  iframe = document.createElement('iframe')
  iframe.id = 'print-iframe'
  iframe.style.position = 'absolute'
  iframe.style.width = '0px'
  iframe.style.height = '0px'
  iframe.style.border = 'none'
  document.body.appendChild(iframe)

  const doc = iframe.contentWindow.document
  doc.open()
  doc.write(printPreviewContent.value)
  doc.close()

  // Give some time for the content to be parsed and images to load if any
  setTimeout(() => {
    iframe.contentWindow.focus()
    iframe.contentWindow.print()
  }, 250)
}

const finishProcess = async () => {
  // Save current SPK data first to ensure we have latest totals
  //await saveSpk()

  // Generate penjualan number
  await generatePenjualanNumber(formData.value.noSpk)

  // Open payment dialog
  showPaymentDialog.value = true
}

const handleSave = async () => {
  await saveSpk()
  // Re-fetch the full SPK (with details) and update the selected row in the table
  if (formData.value.id) {
    await openEditDialog(formData.value)
    nextTick(() => {
      tableRef.value?.selectRowByItem(formData.value)
    })
  }
}

const saveSpk = async () => {
  saving.value = true
  try {
    // If new customer, create pelanggan first
    if (isNewCustomer.value && !isEditMode.value) {
      // Validate required customer fields
      if (!formData.value.nopol || !formData.value.namaPelanggan || !formData.value.merk) {
        $q.notify({
          type: 'warning',
          message: t('pages.spkPage.customerFieldsRequired')
        })
        //saving.value = false
        return
      }

      // Tambah data new pelanggan
      const pelangganData = {
        nopol: formData.value.nopol,
        namaPelanggan: formData.value.namaPelanggan,
        alamat: formData.value.alamat,
        merk: formData.value.merk,
        jenis: formData.value.jenis
      }

      try {
        const pelangganResponse = await api.post('/api/pazaauto/pelanggan', pelangganData)
        if (!pelangganResponse.data.success) {
          throw new Error('Failed to create pelanggan')
        }
        // Link the SPK to the customer that was just created for this vehicle
        formData.value.pelangganId = pelangganResponse.data.data?.id ?? null
        $q.notify({
          type: 'positive',
          message: t('pages.spkPage.customerCreatedSuccess')
        })
        // Refresh vehicle options
        await fetchVehicleOptions()
        isNewCustomer.value = false
      } catch (error) {
        $q.notify({
          type: 'negative',
          message: t('pages.spkPage.customerCreateFailed'),
          caption: error.response?.data?.message || error.message
        })
        saving.value = false
        return
      }
    }

    // Convert selectedMekaniks to List (Array)
    if (selectedMekaniks.value.length > 0) {
      formData.value.mekanikList = selectedMekaniks.value.map(m => ({id: m.id, tugas: m.tugas || 'Utama'}))
    } else {
      formData.value.mekanikList = []
    }

    // Proceed with SPK creation/update
    let response
    if (isEditMode.value) {
      response = await api.put(`/api/pazaauto/spk/${formData.value.id}`, formData.value)
    } else {
      response = await api.post('/api/pazaauto/spk', formData.value)
    }

    if (response.data.success) {
      const result = response.data.data
      $q.notify({
        type: 'positive',
        message: isEditMode.value ? t('pages.spkPage.spkUpdatedSuccess') : t('pages.spkPage.spkCreatedSuccess')
      })
      await fetchSpk()
      if (result) {
        formData.value = {
          ...result,
          details: result.details || []
        }
        initialData.value = JSON.parse(JSON.stringify(formData.value))
        if (!isEditMode.value) {
          isEditMode.value = true
        }
      }
    }
  } catch (error) {
    $q.notify({
      type: 'negative',
      message: t('pages.spkPage.saveFailed'),
      caption: error.response?.data?.message || error.message
    })
  } finally {
    saving.value = false
  }
}

// Payment dialog functions
const generatePenjualanNumber = async (spkNo) => {
  paymentData.value.noPenjualan = `F${spkNo}`
}

const calculateKembalian = () => {
  paymentData.value.kembalian = paymentData.value.uangDibayar - totalToPay.value
}

const determinePaymentStatus = () => {
  if (paymentData.value.uangDibayar >= totalToPay.value) {
    return 'LUNAS'
  } else if (paymentData.value.uangDibayar > 0) {
    return 'DP'
  } else {
    return 'BELUM_LUNAS'
  }
}

const confirmPayment = async () => {
  saving.value = true
  try {
    // Validate payment amount
    if (paymentData.value.uangDibayar <= 0) {
      $q.notify({
        type: 'warning',
        message: t('pages.spkPage.validPaymentAmountRequired')
      })
      saving.value = false
      return
    }

    // Calculate kembalian
    calculateKembalian()

    // Prepare penjualan data
    const penjualanData = {
      noPenjualan: paymentData.value.noPenjualan,
      tanggalJamPenjualan: new Date().toISOString(),
      noSpk: formData.value.noSpk,
      grandTotal: totalToPay.value,
      discount: paymentData.value.discount || 0,
      uangDibayar: paymentData.value.uangDibayar,
      kembalian: paymentData.value.kembalian,
      metodePembayaran: paymentData.value.metodePembayaran,
      statusPembayaran: determinePaymentStatus(),
      keterangan: `Payment for SPK ${formData.value.noSpk}`,
      kendaraanId: formData.value.idKendaraan,
      pelangganId: formData.value.idPelanggan,
      karyawanId: formData.value.idKaryawan
    }

    // Tambah data penjualan
    const penjualanResponse = await api.post('/api/pazaauto/penjualan', penjualanData)

    if (!penjualanResponse.data.success) {
      throw new Error('Failed to create penjualan')
    }

    // Tambah data penjualan details
    const detailPromises = []

    // Add jasa details
    jasaRows.value.forEach((row) => {
      detailPromises.push(api.post('/api/pazaauto/penjualan-detail', {
        noPenjualan: paymentData.value.noPenjualan,
        namaJasaBarang: row.namaItem,
        kategori: 'JASA',
        jasaId: row.jasaId,
        hargaJual: row.harga,
        kuantiti: row.jumlah,
        total: row.harga * row.jumlah,
        keterangan: row.namaItem
      }))
    })

    // Add barang details
    barangRows.value.forEach((row) => {
      detailPromises.push(api.post('/api/pazaauto/penjualan-detail', {
        noPenjualan: paymentData.value.noPenjualan,
        namaJasaBarang: row.namaItem,
        kategori: 'SPAREPART',
        sparepartId: row.sparepartId,
        hargaJual: row.harga,
        kuantiti: row.jumlah,
        total: row.harga * row.jumlah,
        keterangan: row.namaItem
      }))
    })

    // Save all details in parallel
    await Promise.all(detailPromises)

    // Update SPK status to SELESAI
    formData.value.statusSpk = 'SELESAI'
    formData.value.finishedAt = new Date().toISOString()

    // Save SPK
    const spkResponse = await api.put(`/api/pazaauto/spk/${formData.value.id}`, formData.value)

    if (spkResponse.data.success) {
      $q.notify({
        type: 'positive',
        message: t('pages.spkPage.paymentSuccess'),
        caption: t('pages.spkPage.invoiceCreatedCaption', { noPenjualan: paymentData.value.noPenjualan })
      })

      // Close dialogs
      showPaymentDialog.value = false
      closeDialog()

      // Refresh SPK list
      await fetchSpk()
    }
  } catch (error) {
    $q.notify({
      type: 'negative',
      message: t('pages.spkPage.paymentFailed'),
      caption: error.response?.data?.message || error.message
    })
  } finally {
    saving.value = false
  }
}

// Keyboard Shortcuts
useKeyboardShortcuts({
  onSave: () => {
    if (!saving.value && formData.value.statusSpk !== 'SELESAI' && formData.value.statusSpk !== 'BATAL') {
      if (!isEditMode.value || isDirty(formData.value)) {
        saveSpk()
      }
    } else if (showPaymentDialog.value && !saving.value) {
      confirmPayment()
    }
  },
  onDelete: () => {
    if (isEditMode.value && !deleting.value && formData.value.statusSpk !== 'SELESAI' && formData.value.statusSpk !== 'BATAL') {
      confirmDelete(formData.value)
    }
  },
  onNew: () => {
    openCreateDialog()
  }
})

const confirmDelete = (row) => {
  itemToDelete.value = row
  showDeleteDialog.value = true
}

const deleteSpk = async () => {
  deleting.value = true
  try {
    const response = await api.delete(`/api/pazaauto/spk/${itemToDelete.value.id}`)
    if (response.data.success) {
      $q.notify({
        type: 'positive',
        message: t('pages.spkPage.deleteSuccess')
      })
      showDeleteDialog.value = false
      itemToDelete.value = null
      await fetchSpk()
      resetForm()
      isEditMode.value = false
    }
  } catch (error) {
    $q.notify({
      type: 'negative',
      message: t('pages.spkPage.deleteFailed'),
      caption: error.response?.data?.message || error.message
    })
  } finally {
    deleting.value = false
  }
}

const formatCurrency = (value) => {
  if (!value) return 'Rp 0'
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0
  }).format(value)
}

const formatNumber = (value) => {
  if (!value) return '0'
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0
  }).format(value)
}

const getStatusColor = (status) => {
  if (!status) return 'grey'
  const statusLower = status.toLowerCase()
  if (statusLower.includes('selesai') || statusLower.includes('complete')) return 'green'
  if (statusLower.includes('proses') || statusLower.includes('progress')) return 'orange'
  if (statusLower.includes('batal') || statusLower.includes('cancel')) return 'red'
  return 'blue'
}

const constructNopolOptions = (formData) => {
  if (!isNewCustomer.value) {
    if (formData.nopol) {
      return `${formData.nopol} - ${formData.namaPelanggan}`
    }
  }
  return formData
}

// Detail SPK Methods
const fetchJasa = async () => {
  try {
    const response = await api.get('/api/pazaauto/jasa')
    if (response.data.success) {
      allJasaOptions.value = response.data.data || []
    }
  } catch (error) {
    console.error('Failed to fetch jasa', error)
  }
}

const fetchBarang = async () => {
  try {
    const response = await api.get('/api/pazaauto/barang')
    if (response.data.success) {
      allBarangOptions.value = response.data.data || []
    }
  } catch (error) {
    console.error('Failed to fetch barang', error)
  }
}

// Vehicle data fetching functions
const fetchMerkOptions = async () => {
  loadingMerk.value = true
  try {
    const response = await api.get('/api/pazaauto/kendaraan/merk/distinct')
    if (response.data.success) {
      merkOptions.value = response.data.data || []
    }
  } catch (error) {
    console.error('Failed to fetch merk options', error)
    $q.notify({
      type: 'negative',
      message: t('pages.spkPage.fetchMerkOptionsFailed'),
      caption: error.response?.data?.message || error.message
    })
  } finally {
    loadingMerk.value = false
  }
}

const fetchJenisOptions = async (merk = null) => {
  loadingJenis.value = true
  try {
    const url = merk
      ? `/api/pazaauto/kendaraan/jenis/by-merk?merk=${encodeURIComponent(merk)}`
      : '/api/pazaauto/kendaraan/jenis/distinct'

    const response = await api.get(url)
    if (response.data.success) {
      if (merk) {
        filteredJenisOptions.value = response.data.data || []
      } else {
        allJenisOptions.value = response.data.data || []
        filteredJenisOptions.value = allJenisOptions.value
      }
    }
  } catch (error) {
    console.error('Failed to fetch jenis options', error)
    $q.notify({
      type: 'negative',
      message: t('pages.spkPage.fetchJenisOptionsFailed'),
      caption: error.response?.data?.message || error.message
    })
  } finally {
    loadingJenis.value = false
  }
}

// Filter functions for dropdowns
// eslint-disable-next-line no-unused-vars
const filterMerk = (val, update, _abort) => {
  update(() => {
    if (val === '') {
      // Return all merk options
      return
    }
    const needle = val.toLowerCase()
    merkOptions.value = merkOptions.value.filter(v =>
      v.toLowerCase().indexOf(needle) > -1
    )
  })
}

// eslint-disable-next-line no-unused-vars
const filterJenis = (val, update, _abort) => {
  update(() => {
    if (val === '') {
      // Return filtered jenis options
      return
    }
    const needle = val.toLowerCase()
    filteredJenisOptions.value = filteredJenisOptions.value.filter(v =>
      v.toLowerCase().indexOf(needle) > -1
    )
  })
}

// Watch for merk changes to filter jenis
watch(() => formData.value.merk, async (newMerk, oldMerk) => {
  if (newMerk && isNewCustomer.value) {
    // Reset jenis when merk changes to prevent invalid combinations
    if (oldMerk && oldMerk !== newMerk) {
      formData.value.jenis = ''
    }
    await fetchJenisOptions(newMerk)
  } else if (!newMerk) {
    // Reset jenis options when merk is cleared
    filteredJenisOptions.value = allJenisOptions.value
    formData.value.jenis = ''
  }
})

// Watch for jenis changes to auto-select merk if needed
watch(() => formData.value.jenis, async (newJenis) => {
  if (newJenis && isNewCustomer.value && !formData.value.merk) {
    // If jenis is selected but merk is not, try to find the merk
    // This requires an additional API call or we can use the existing data
    // For now, we'll need to implement a function to find merk by jenis
    await findMerkByJenis(newJenis)
  }
})

const findMerkByJenis = async (jenis) => {
  try {
    // This would need a new endpoint or we can fetch all vehicles and filter
    // For now, let's assume we need to create a new endpoint
    const response = await api.get('/api/pazaauto/kendaraan', {
      params: { search: jenis }
    })
    if (response.data.success && response.data.data.length > 0) {
      // Get the first matching merk
      const firstMatch = response.data.data[0]
      if (firstMatch.merk) {
        formData.value.merk = firstMatch.merk
      }
    }
  } catch (error) {
    console.error('Failed to find merk by jenis', error)
  }
}

// Vehicle creation functions
const checkAndShowVehicleDialog = (merk, jenis) => {
  if (!merk || !jenis) return

  const merkExists = merkOptions.value.includes(merk)
  const jenisExists = filteredJenisOptions.value.includes(jenis)

  if (!merkExists || !jenisExists) {
    newVehicleData.value = { merk, jenis, keterangan: '' }
    showVehicleDialog.value = true
  }
}

const confirmAddVehicle = async () => {
  saving.value = true
  try {
    const vehicleData = {
      merk: newVehicleData.value.merk,
      jenis: newVehicleData.value.jenis,
      keterangan: newVehicleData.value.keterangan
    }

    const response = await api.post('/api/pazaauto/kendaraan', vehicleData)
    if (response.data.success) {
      $q.notify({
        type: 'positive',
        message: t('pages.spkPage.vehicleAddedSuccess')
      })

      // Refresh vehicle options
      await Promise.all([fetchMerkOptions(), fetchJenisOptions()])

      // If merk was selected, refresh filtered jenis
      if (formData.value.merk) {
        await fetchJenisOptions(formData.value.merk)
      }

      showVehicleDialog.value = false
    }
  } catch (error) {
    $q.notify({
      type: 'negative',
      message: t('pages.spkPage.vehicleAddFailed'),
      caption: error.response?.data?.message || error.message
    })
  } finally {
    saving.value = false
  }
}

const handleUpdateMasterJasa = async (payload) => {
  try {
    const response = await api.put(`/api/pazaauto/jasa/${payload.id}`, payload)
    if (response.data.success) {
      $q.notify({
        type: 'positive',
        message: t('pages.spkPage.masterJasaUpdated')
      })
      await fetchJasa()
      await fetchSpk()
    }
  } catch (error) {
    console.error('Failed to update master jasa', error)
    $q.notify({
      type: 'negative',
      message: t('pages.spkPage.masterJasaUpdateFailed'),
      caption: error.response?.data?.message || error.message
    })
  }
}

const handleUpdateMasterBarang = async (payload) => {
  try {
    const response = await api.put(`/api/pazaauto/barang/${payload.id}`, payload)
    if (response.data.success) {
      $q.notify({
        type: 'positive',
        message: t('pages.spkPage.masterBarangUpdated')
      })
      await fetchBarang()
      await fetchSpk()
    }
  } catch (error) {
    console.error('Failed to update master barang', error)
    $q.notify({
      type: 'negative',
      message: t('pages.spkPage.masterBarangUpdateFailed'),
      caption: error.response?.data?.message || error.message
    })
  }
}

// Handle pelanggan data update from inline editing
const handlePelangganUpdated = async (payload) => {
  try {
    // Refresh vehicle options to update dropdown options
    await fetchVehicleOptions()

    // Refresh SPK table to show updated pelanggan data
    await fetchSpk()

    // Update the current SPK form data with the new values
    const updatedVehicle = vehicleOptions.value.find(v => v.nopol === payload.nopol)
    if (updatedVehicle) {
      // Update the form data with the latest values from vehicle options
      if (payload.field === 'namaPelanggan') {
        formData.value.namaPelanggan = payload.value
      } else if (payload.field === 'alamat') {
        formData.value.alamat = payload.value
      } else if (payload.field === 'merk') {
        formData.value.merk = payload.value
      } else if (payload.field === 'jenis') {
        formData.value.jenis = payload.value
      }

      // Also update the filtered vehicle options to reflect changes
      const filteredIndex = filteredVehicleOptions.value.findIndex(v => v.nopol === payload.nopol)
      if (filteredIndex !== -1) {
        filteredVehicleOptions.value[filteredIndex] = {...updatedVehicle}
      }
    }

    $q.notify({
      type: 'positive',
      message: t('pages.spkPage.pelangganUpdatedInForm')
    })
  } catch (error) {
    console.error('Failed to refresh pelanggan data', error)
    $q.notify({
      type: 'negative',
      message: t('pages.spkPage.pelangganUpdateInFormFailed'),
      caption: error.message
    })
  }
}

// Watchers
let searchTimeout = null
watch(searchText, (newVal) => {
  console.log('searchText changed to:', newVal)
  // Debounce search to avoid too many API calls
  if (searchTimeout) {
    clearTimeout(searchTimeout)
  }
  searchTimeout = setTimeout(() => {
    // Reset to page 1 when searching
    pagination.value.page = 1
    fetchSpk()
  }, 500)
})

// Watch filter status changes
watch(filterStatus, (newVal) => {
  console.log('filterStatus changed to:', newVal)
  // Save to localStorage
  saveFilterToStorage(newVal)
  // Reset to page 1 when filtering
  pagination.value.page = 1
  fetchSpk()
})

// Watch today filter changes
// Watch date range changes
watch(dateRange, () => {
  pagination.value.page = 1
  fetchSpk()
}, { deep: true })

watch(filterToday, (newVal) => {
  console.log('filterToday changed to:', newVal)
  // Reset to page 1 when filtering
  pagination.value.page = 1
  fetchSpk()
})

// Lifecycle
onMounted(() => {
  fetchSpk()
  fetchVehicleOptions()
  fetchKaryawan()
  openCreateDialog()
})

// A search typed just before leaving would otherwise fire against a page that is gone
onBeforeUnmount(() => {
  clearTimeout(searchTimeout)
})
</script>

<style lang="sass" scoped>
.dialog-spk
  min-width: calc(80vw - 48px)

.my-sticky-header-table
  max-height: 70vh

  thead tr th
    position: sticky
    z-index: 1
    background-color: #ffffff

  thead tr:first-child th
    top: 0

.cursor-pointer-rows
  :deep(tbody tr)
    cursor: pointer
</style>
