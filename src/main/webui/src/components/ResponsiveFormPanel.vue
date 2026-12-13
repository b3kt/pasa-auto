<template>
  <q-splitter
    v-if="!isMobile"
    :model-value="splitterModel"
    @update:model-value="$emit('update:splitterModel', $event)"
    :limits="limits"
    :horizontal="horizontal"
    :style="splitterStyle"
  >
    <template v-slot:before>
      <slot name="before" />
    </template>
    <template v-slot:after>
      <slot name="after" />
    </template>
  </q-splitter>

  <div v-else class="column no-wrap full-width" style="min-width: 0" :style="splitterStyle">
    <slot name="before" />
  </div>

  <!-- Mobile/tablet: the right-hand form becomes a full-height bottom sheet -->
  <q-dialog
    v-if="isMobile"
    :model-value="modelValue"
    @update:model-value="$emit('update:modelValue', $event)"
    position="bottom"
    full-width
    transition-show="slide-up"
    transition-hide="slide-down"
  >
    <q-card class="column form-sheet">
      <q-card-section class="row items-center q-pa-sm form-sheet__header">
        <q-space />
        <q-btn
          flat
          round
          dense
          icon="close"
          :aria-label="$t('close')"
          @click="$emit('update:modelValue', false)"
        />
      </q-card-section>
      <div class="col form-sheet__body">
        <slot name="after" />
      </div>
    </q-card>
  </q-dialog>
</template>

<script setup>
import { computed } from 'vue'
import { useQuasar } from 'quasar'

defineProps({
  modelValue: { type: Boolean, default: false },
  splitterModel: { type: Number, default: 70 },
  limits: { type: Array, default: () => [50, 100] },
  horizontal: { type: Boolean, default: false },
  splitterStyle: {
    type: String,
    default: 'height: calc(100vh - 100px)'
  }
})

defineEmits(['update:modelValue', 'update:splitterModel'])

const $q = useQuasar()
const isMobile = computed(() => $q.screen.lt.md)
</script>
