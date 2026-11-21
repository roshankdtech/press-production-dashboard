<script setup lang="ts">
import { t } from '../logic/i18n'
import { computed, ref, watch } from 'vue'
import type { AppConfig, MetricDirection } from '../types/config'
import { parseConfigJson, validateConfig } from '../logic/configStore'

const props = defineProps<{
  config: AppConfig
}>()

const emit = defineEmits<{
  save: [config: AppConfig]
  reset: []
}>()

function clone(config: AppConfig): AppConfig {
  return JSON.parse(JSON.stringify(config)) as AppConfig
}

const draft = ref<AppConfig>(clone(props.config))
const errors = ref<string[]>([])
const importMessage = ref('')

watch(
  () => props.config,
  (config) => {
    draft.value = clone(config)
    errors.value = []
  },
  { deep: true },
)

const inputClass = 'mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm'

function save() {
  const problems = validateConfig(draft.value)
  errors.value = problems
  if (problems.length === 0) {
    emit('save', clone(draft.value))
  }
}

function discard() {
  draft.value = clone(props.config)
  errors.value = []
  importMessage.value = ''
}

/** WP8.4: downloads the current settings as a JSON file. */
function exportJson() {
  const blob = new Blob([JSON.stringify(props.config, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'press-poc-settings.json'
  link.click()
  URL.revokeObjectURL(url)
}

/** WP8.4: loads settings from a JSON file into the form. Nothing is applied until Save. */
async function importJson(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  const result = parseConfigJson(await file.text())
  if (result.config) {
    draft.value = result.config
    errors.value = []
    importMessage.value = t('settings.loaded', { name: file.name })
  } else {
    errors.value = result.errors
    importMessage.value = ''
  }
}

function resetToDefaults() {
  emit('reset')
  importMessage.value = ''
}

const directionOptions = computed(() => [
  { value: 'higher_is_better' as MetricDirection, label: t('settings.higher') },
  { value: 'lower_is_better' as MetricDirection, label: t('settings.lower') },
])
</script>

<template>
  <section class="rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-200" :aria-label="t('settings.title')">
    <h2 class="text-lg font-bold">{{ t('settings.title') }}</h2>
    <p class="mt-1 text-sm text-gray-600">
      {{ t('settings.note') }}
    </p>

    <ul v-if="errors.length" class="mt-3 list-inside list-disc rounded bg-red-50 p-3 text-sm text-red-800">
      <li v-for="error in errors" :key="error">{{ error }}</li>
    </ul>
    <p v-if="importMessage" class="mt-3 text-sm text-green-700">{{ importMessage }}</p>

    <div class="mt-4 grid gap-6 md:grid-cols-2">
      <!-- WP8.1: thresholds -->
      <fieldset class="space-y-3 rounded border border-gray-200 p-3">
        <legend class="px-1 text-sm font-semibold">{{ t('settings.thresholds') }}</legend>
        <label class="block text-sm">
          {{ t('settings.speedGood') }}
          <input v-model.number="draft.thresholds.speed.goodFromPercent" type="number" step="0.1" :class="inputClass" />
        </label>
        <label class="block text-sm">
          {{ t('settings.speedAttention') }}
          <input
            v-model.number="draft.thresholds.speed.needsAttentionBelowPercent"
            type="number"
            step="0.1"
            :class="inputClass"
          />
        </label>
        <label class="block text-sm">
          {{ t('settings.lossGood') }}
          <input
            v-model.number="draft.thresholds.loss.goodAtOrBelowPercent"
            type="number"
            step="0.1"
            :class="inputClass"
          />
        </label>
        <label class="block text-sm">
          {{ t('settings.lossAttention') }}
          <input
            v-model.number="draft.thresholds.loss.needsAttentionAbovePercent"
            type="number"
            step="0.1"
            :class="inputClass"
          />
        </label>
        <label class="block text-sm">
          {{ t('settings.lossChecked') }}
          <input
            v-model.number="draft.thresholds.loss.toBeCheckedAbovePercent"
            type="number"
            step="0.1"
            :class="inputClass"
          />
        </label>
      </fieldset>

      <!-- WP8.2: metric directions and comment tone -->
      <fieldset class="space-y-3 rounded border border-gray-200 p-3">
        <legend class="px-1 text-sm font-semibold">{{ t('settings.directionTone') }}</legend>
        <label class="block text-sm">
          {{ t('settings.productionSpeed') }}
          <select v-model="draft.metricDirections.speed" :class="inputClass">
            <option v-for="o in directionOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
          </select>
        </label>
        <label class="block text-sm">
          {{ t('settings.lossRate') }}
          <select v-model="draft.metricDirections.loss" :class="inputClass">
            <option v-for="o in directionOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
          </select>
        </label>
        <label class="block text-sm">
          {{ t('settings.productionCount') }}
          <select v-model="draft.metricDirections.productionCount" :class="inputClass">
            <option v-for="o in directionOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
          </select>
        </label>
        <label class="block text-sm">
          {{ t('settings.tone') }}
          <textarea v-model="draft.commentStyle.tone" rows="2" :class="inputClass"></textarea>
        </label>
        <label class="block text-sm">
          {{ t('settings.maxChars') }}
          <input v-model.number="draft.commentStyle.maxShortCommentCharacters" type="number" min="1" :class="inputClass" />
        </label>
      </fieldset>

      <!-- Other values from config.json -->
      <fieldset class="space-y-3 rounded border border-gray-200 p-3">
        <legend class="px-1 text-sm font-semibold">{{ t('settings.judgmentFiles') }}</legend>
        <label class="block text-sm">
          {{ t('settings.ignoreSpeed') }}
          <input v-model.number="draft.validation.excludeSpeedAtOrBelow" type="number" step="any" :class="inputClass" />
        </label>
        <label class="block text-sm">
          {{ t('settings.ignoreLoss') }}
          <input v-model.number="draft.validation.maxLossRatePercent" type="number" step="any" :class="inputClass" />
        </label>
        <label class="block text-sm">
          {{ t('settings.minDays') }}
          <input
            v-model.number="draft.averaging.minDaysForConfidentComparison"
            type="number"
            min="1"
            :class="inputClass"
          />
        </label>
        <!-- WP8.3: file name patterns -->
        <label class="block text-sm">
          {{ t('settings.monthlyPattern') }}
          <input v-model="draft.files.monthlyNamePattern" type="text" :class="inputClass" />
        </label>
        <label class="block text-sm">
          {{ t('settings.dailyPattern') }}
          <input v-model="draft.files.dailyNamePattern" type="text" :class="inputClass" />
        </label>
      </fieldset>
    </div>

    <div class="mt-6 flex flex-wrap items-center gap-3">
      <button type="button" class="rounded bg-gray-800 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-700" @click="save">
        {{ t('settings.save') }}
      </button>
      <button type="button" class="rounded border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50" @click="discard">
        {{ t('settings.discard') }}
      </button>
      <!-- WP8.4: import and export -->
      <button type="button" class="rounded border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50" @click="exportJson">
        {{ t('settings.export') }}
      </button>
      <label class="cursor-pointer rounded border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50">
        {{ t('settings.import') }}
        <input type="file" accept=".json,application/json" class="hidden" @change="importJson" />
      </label>
      <button type="button" class="rounded px-4 py-2 text-sm text-red-700 hover:bg-red-50" @click="resetToDefaults">
        {{ t('settings.reset') }}
      </button>
    </div>
  </section>
</template>
