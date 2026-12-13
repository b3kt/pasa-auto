<template>
  <q-page padding>
    <ResponsiveFormPanel
      v-model="showDialog"
      v-model:splitter-model="splitterModel"
      :limits="[50, 100]"
      splitter-style="height: calc(100vh - 100px)"
    >
      <template v-slot:before>
        <q-splitter v-model="tableSplitterModel" horizontal :limits="[20, 80]" style="height: 100%">
          <template v-slot:before>
            <!-- Merk Kendaraan (master) -->
            <GenericTable :rows="merkRows" :columns="merkColumns" :loading="merkLoading" :pagination="merkPagination"
                          @update:pagination="merkPagination = $event" @request="merkOnRequest" @search="merkOnSearch"
                          :on-edit="openMerkEdit" ref="merkTableRef" :table-height="merkTableHeight"
                          :search-placeholder="$t('pages.kendaraanPage.merkSearchPlaceholder')">
              <template v-slot:title>
              <div class="row items-center q-px-sm">
                <div class="text-h6 q-mb-md">{{ $t('pages.kendaraanPage.merkTitle') }}</div>
                  <q-space/>
                <q-btn flat dense icon="add" :label="$t('pages.kendaraanPage.merkButton')" color="primary" @click="openMerkCreate"/>
              </div>


              </template>
            </GenericTable>
          </template>

          <template v-slot:after>
            <!-- Kendaraan (detail, filtered by selected merk) -->
            <GenericTable :key="selectedMerk?.id ?? 'none'" :rows="kendaraanRows" :columns="kendaraanColumns"
                          :loading="kendaraanLoading" :pagination="kendaraanPagination"
                          @update:pagination="kendaraanPagination = $event" @request="onKendaraanRequest"
                          @search="onKendaraanSearch" :on-edit="openKendaraanEdit" ref="kendaraanTableRef"
                          :table-height="kendaraanTableHeight" :search-placeholder="$t('pages.kendaraanPage.kendaraanSearchPlaceholder')">
              <template v-slot:title>
              <div class="row items-center q-px-sm q-pt-md">

                <div class="text-h6 q-mb-md">{{ $t('pages.kendaraanPage.jenisTitle') }}
                  <span v-if="selectedMerk" class="text-primary"> {{ selectedMerk.nama }}</span>
                </div>
                <q-space/>
                <q-btn flat dense icon="add" :label="$t('pages.kendaraanPage.kendaraanButton')" color="primary" :disable="!selectedMerk"
                       @click="openKendaraanCreate">
                  <q-tooltip v-if="!selectedMerk">{{ $t('pages.kendaraanPage.selectMerkFirst') }}</q-tooltip>
                </q-btn>
              </div>

              </template>
              <template v-slot:no-data>
                <div class="full-width text-center text-grey q-pa-md">
                  {{ selectedMerk ? $t('pages.kendaraanPage.noKendaraanForMerk') : $t('pages.kendaraanPage.selectMerkToView') }}
                </div>
              </template>
            </GenericTable>
          </template>
        </q-splitter>
      </template>

      <template v-slot:after>
        <div class="q-pa-md scroll" style="height: 100%">
          <!-- Merk form -->
          <template v-if="activeForm === 'merk'">
            <div class="row items-center q-mb-md">
              <div class="text-h6">{{ merkIsEditMode ? $t('pages.kendaraanPage.editMerkTitle') : $t('pages.kendaraanPage.createMerkTitle') }}</div>
              <q-space/>
              <q-btn v-if="merkIsEditMode" flat round dense icon="add" @click="openMerkCreate">
                <q-tooltip>{{ $t('pages.kendaraanPage.newMerkTooltip') }}</q-tooltip>
              </q-btn>
            </div>
            <q-form @submit="handleMerkSave" class="q-gutter-md">
              <q-input v-model="merkForm.nama" :label="$t('pages.kendaraanPage.merkNameLabel')" outlined dense maxlength="50"
                       :hint="$t('pages.kendaraanPage.merkNameHint')"
                       :rules="[val => !!val && !!val.trim() || $t('pages.kendaraanPage.merkNameRequired')]"/>
              <q-input v-model="merkForm.keterangan" :label="$t('notes')" outlined dense type="textarea" rows="2"/>

              <div class="row justify-end q-mt-md q-gutter-sm">
                <q-btn v-if="merkIsEditMode" :label="$t('delete')" color="negative" flat
                       @click="merkConfirmDelete(merkForm)" :loading="merkDeleting"/>
                <q-btn :label="$t('save')" type="submit" color="primary" :loading="merkSaving"
                       :disable="merkIsEditMode && !merkIsDirty(merkForm)"/>
              </div>
            </q-form>
          </template>

          <!-- Kendaraan form -->
          <template v-else>
            <div class="row items-center q-mb-md">
              <div class="text-h6">{{ kendaraanIsEditMode ? $t('pages.kendaraanPage.editKendaraanTitle') : $t('pages.kendaraanPage.createKendaraanTitle') }}</div>
              <q-space/>
              <q-btn v-if="kendaraanIsEditMode" flat round dense icon="add" @click="openKendaraanCreate">
                <q-tooltip>{{ $t('pages.kendaraanPage.newKendaraanTooltip') }}</q-tooltip>
              </q-btn>
            </div>
            <q-form @submit="handleKendaraanSave" class="q-gutter-md">
              <q-select v-model="kendaraanForm.merkId" :label="$t('pages.kendaraanPage.merkLabel')" outlined dense
                        :options="merkOptions" option-value="id" option-label="nama" emit-value map-options
                        :disable="kendaraanIsEditMode"
                        :rules="[val => !!val || $t('pages.kendaraanPage.merkRequired')]" hide-bottom-space/>
              <q-input v-model="kendaraanForm.jenis" :label="$t('pages.kendaraanPage.jenisLabel')" outlined dense
                       :rules="[val => !!val || $t('pages.kendaraanPage.jenisRequired')]" hide-bottom-space/>
              <q-input v-model="kendaraanForm.model" :label="$t('pages.kendaraanPage.modelLabel')" outlined dense/>
              <q-input v-model="kendaraanForm.keterangan" :label="$t('notes')" outlined dense type="textarea" rows="2"/>

              <div class="row justify-end q-mt-md q-gutter-sm">
                <q-btn v-if="kendaraanIsEditMode" :label="$t('delete')" color="negative" flat
                       @click="kendaraanConfirmDelete(kendaraanForm)" :loading="kendaraanDeleting"/>
                <q-btn :label="$t('save')" type="submit" color="primary" :loading="kendaraanSaving"
                       :disable="kendaraanIsEditMode && !kendaraanIsDirty(kendaraanForm)"/>
              </div>
            </q-form>
          </template>
        </div>
      </template>
    </ResponsiveFormPanel>

    <!-- Delete Confirmation Dialogs -->
    <GenericDialog v-model="merkShowDeleteDialog" :title="$t('confirmDeleteTitle')" min-width="400px" position="standard">
      {{ $t('pages.kendaraanPage.confirmDeleteMerkMessage', { nama: merkForm.nama }) }}
      <template #actions>
        <q-btn flat :label="$t('cancel')" color="primary" @click="merkShowDeleteDialog = false"/>
        <q-btn flat :label="$t('deleteOnlyButton')" color="negative" @click="deleteMerk" :loading="merkDeleting"/>
      </template>
    </GenericDialog>

    <GenericDialog v-model="kendaraanShowDeleteDialog" :title="$t('confirmDeleteTitle')" min-width="400px"
                   position="standard">
      {{ $t('pages.kendaraanPage.confirmDeleteKendaraanMessage') }}
      <template #actions>
        <q-btn flat :label="$t('cancel')" color="primary" @click="kendaraanShowDeleteDialog = false"/>
        <q-btn flat :label="$t('deleteOnlyButton')" color="negative" @click="deleteKendaraan" :loading="kendaraanDeleting"/>
      </template>
    </GenericDialog>
  </q-page>
</template>

<script setup>
import ResponsiveFormPanel from 'components/ResponsiveFormPanel.vue'
import {ref, computed, watch, onMounted} from 'vue'
import {api} from 'boot/axios'
import {useI18n} from 'vue-i18n'
import GenericTable from 'components/GenericTable.vue'
import GenericDialog from 'components/GenericDialog.vue'
import {useCrud} from 'src/composables/useCrud'
import {useKeyboardShortcuts} from 'src/composables/useKeyboardShortcuts'

const { t } = useI18n()
const MERK_API = '/api/pazaauto/merk-kendaraan'
const KENDARAAN_API = '/api/pazaauto/kendaraan'

const splitterModel = ref(60)
// Horizontal split between the merk (top) and kendaraan (bottom) tables, in percent
const tableSplitterModel = ref(40)

// Each table fills its splitter pane: pane height minus section header + GenericTable padding
// (the search toolbar lives inside the table's top bar, so it's part of the table height)
const PANE_CHROME = '80px'
const paneTableHeight = (percent) => `calc((100vh - 100px) * ${percent / 100} - ${PANE_CHROME})`
const merkTableHeight = computed(() => paneTableHeight(tableSplitterModel.value))
const kendaraanTableHeight = computed(() => paneTableHeight(100 - tableSplitterModel.value))
const merkTableRef = ref(null)
const kendaraanTableRef = ref(null)

// Which entity the right-hand form is editing
const activeForm = ref('merk')
// Either form opening shows the shared mobile sheet
const showDialog = computed({
  get: () => merkShowDialog.value || kendaraanShowDialog.value,
  set: (val) => {
    if (!val) {
      merkShowDialog.value = false
      kendaraanShowDialog.value = false
    }
  }
})
const selectedMerk = ref(null)

// ── Merk (master) ──────────────────────────────────────────────────────────
const {
  rows: merkRows,
  loading: merkLoading,
  saving: merkSaving,
  deleting: merkDeleting,
  showDialog: merkShowDialog,
  showDeleteDialog: merkShowDeleteDialog,
  isEditMode: merkIsEditMode,
  pagination: merkPagination,
  fetchData: merkFetchData,
  onRequest: merkOnRequest,
  onSearch: merkOnSearch,
  saveData: merkSaveData,
  confirmDelete: merkConfirmDelete,
  deleteItem: merkDeleteItem,
  openCreateDialog: merkOpenCreate,
  openEditDialog: merkOpenEdit,
  isDirty: merkIsDirty
} = useCrud({baseApiUrl: MERK_API, enableCache: true})

const emptyMerk = () => ({id: null, nama: '', keterangan: ''})
const merkForm = ref(emptyMerk())

// All merk, for the kendaraan form's merk select
const merkOptions = ref([])
const fetchMerkOptions = async () => {
  try {
    const response = await api.get(MERK_API)
    if (response.data.success) {
      merkOptions.value = response.data.data || []
    }
  } catch (error) {
    console.error('Failed to fetch merk options', error)
  }
}

const openMerkCreate = () => {
  activeForm.value = 'merk'
  merkOpenCreate(() => {
    merkForm.value = emptyMerk()
  })
}

const openMerkEdit = (row) => {
  activeForm.value = 'merk'
  merkOpenEdit(row, (r) => {
    merkForm.value = {...r}
  })
  selectMerk(row)
}

const handleMerkSave = async () => {
  const wasEdit = merkIsEditMode.value
  const result = await merkSaveData(merkForm.value)
  if (result) {
    await fetchMerkOptions()
    openMerkEdit(result)
    if (!wasEdit) {
      merkTableRef.value?.selectRowByItem(result)
    }
  }
}

const deleteMerk = async () => {
  const deletedId = merkForm.value.id
  const success = await merkDeleteItem()
  if (success) {
    await fetchMerkOptions()
    if (selectedMerk.value?.id === deletedId) {
      selectMerk(null)
    }
    if (merkRows.value.length > 0) {
      openMerkEdit(merkRows.value[0])
      merkTableRef.value?.selectRow(0)
    } else {
      openMerkCreate()
    }
  }
}

// ── Kendaraan (detail, filtered by selected merk) ─────────────────────────
const {
  rows: kendaraanRows,
  loading: kendaraanLoading,
  saving: kendaraanSaving,
  deleting: kendaraanDeleting,
  showDialog: kendaraanShowDialog,
  showDeleteDialog: kendaraanShowDeleteDialog,
  isEditMode: kendaraanIsEditMode,
  pagination: kendaraanPagination,
  searchText: kendaraanSearchText,
  fetchData: kendaraanFetchData,
  onRequest: kendaraanOnRequest,
  onSearch: kendaraanOnSearch,
  saveData: kendaraanSaveData,
  confirmDelete: kendaraanConfirmDelete,
  deleteItem: kendaraanDeleteItem,
  openCreateDialog: kendaraanOpenCreate,
  openEditDialog: kendaraanOpenEdit,
  isDirty: kendaraanIsDirty
} = useCrud({
  baseApiUrl: KENDARAAN_API,
  enableCache: true,
  extraParams: () => (selectedMerk.value ? {merkId: selectedMerk.value.id} : {})
})

const emptyKendaraan = () => ({
  id: null,
  merkId: selectedMerk.value?.id ?? null,
  jenis: '',
  model: '',
  keterangan: ''
})
const kendaraanForm = ref(emptyKendaraan())

// Without a selected merk the kendaraan table stays empty instead of listing everything
const onKendaraanRequest = (props) => {
  if (selectedMerk.value) kendaraanOnRequest(props)
}
const onKendaraanSearch = (val) => {
  if (selectedMerk.value) kendaraanOnSearch(val)
}

const selectMerk = (merk) => {
  if (selectedMerk.value?.id === merk?.id) {
    selectedMerk.value = merk
    return
  }
  selectedMerk.value = merk
  kendaraanSearchText.value = ''
  kendaraanPagination.value.page = 1
  kendaraanRows.value = []
  if (merk) kendaraanFetchData()
}

const openKendaraanCreate = () => {
  if (!selectedMerk.value) return
  activeForm.value = 'kendaraan'
  kendaraanOpenCreate(() => {
    kendaraanForm.value = emptyKendaraan()
  })
}

const openKendaraanEdit = (row) => {
  activeForm.value = 'kendaraan'
  kendaraanOpenEdit(row, (r) => {
    kendaraanForm.value = {...r}
  })
}

const handleKendaraanSave = async () => {
  const wasEdit = kendaraanIsEditMode.value
  const result = await kendaraanSaveData(kendaraanForm.value)
  if (result) {
    kendaraanForm.value = {...result}
    if (!wasEdit) {
      openKendaraanEdit(result)
      kendaraanTableRef.value?.selectRowByItem(result)
    }
  }
}

const deleteKendaraan = async () => {
  const success = await kendaraanDeleteItem()
  if (success) {
    openKendaraanCreate()
  }
}

// Auto-select the first merk once the master table has data, matching the
// row GenericTable highlights by default.
watch(merkRows, (rows) => {
  if (!selectedMerk.value && rows && rows.length > 0) {
    openMerkEdit(rows[0])
  }
})

// Keyboard Shortcuts act on whichever form is active
useKeyboardShortcuts({
  onSave: () => {
    if (activeForm.value === 'merk') {
      if (!merkSaving.value && !(merkIsEditMode.value && !merkIsDirty(merkForm.value))) handleMerkSave()
    } else if (!kendaraanSaving.value && !(kendaraanIsEditMode.value && !kendaraanIsDirty(kendaraanForm.value))) {
      handleKendaraanSave()
    }
  },
  onDelete: () => {
    if (activeForm.value === 'merk') {
      if (merkIsEditMode.value && !merkDeleting.value) merkConfirmDelete(merkForm.value)
    } else if (kendaraanIsEditMode.value && !kendaraanDeleting.value) {
      kendaraanConfirmDelete(kendaraanForm.value)
    }
  },
  onNew: () => {
    if (activeForm.value === 'kendaraan') {
      openKendaraanCreate()
    } else {
      openMerkCreate()
    }
  }
})

// Table Columns
const merkColumns = computed(() => [
  {name: 'nama', required: true, label: t('pages.kendaraanPage.merkColumn'), align: 'left', field: 'nama', sortable: true},
  {name: 'keterangan', label: t('notes'), align: 'left', field: 'keterangan', sortable: true}
])

const kendaraanColumns = computed(() => [
  {name: 'jenis', required: true, label: t('pages.kendaraanPage.jenisColumn'), align: 'left', field: 'jenis', sortable: true},
  {name: 'model', label: t('pages.kendaraanPage.modelColumn'), align: 'left', field: 'model', sortable: true},
  {name: 'keterangan', label: t('notes'), align: 'left', field: 'keterangan', sortable: true}
])

// Lifecycle
onMounted(() => {
  merkFetchData()
  fetchMerkOptions()
})
</script>

<style lang="sass" scoped>
</style>
