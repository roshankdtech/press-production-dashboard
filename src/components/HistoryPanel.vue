<script setup lang="ts">
import { t } from '../logic/i18n'
import { computed, ref, watch } from 'vue'
import type { HistoryEntry } from '../logic/historyStore'
import { historyToCsv } from '../logic/historyStore'
import { formatDiff, formatValue } from '../logic/format'
import { judgmentStyle, overallStyle } from '../logic/judgmentStyle'
import JudgmentBadge from './JudgmentBadge.vue'

const props = defineProps<{
  entries: HistoryEntry[]
}>()

const selectedDate = ref('')

// Default to the newest saved date, and move off a date that no longer exists.
watch(
  () => props.entries,
  (entries) => {
    if (!entries.some((e) => e.date === selectedDate.value)) {
      selectedDate.value = entries[0]?.date ?? ''
    }
  },
  { immediate: true },
)

const selected = computed(() => props.entries.find((e) => e.date === selectedDate.value) ?? null)

function exportCsv() {
  // BOM at the start so Excel opens the Japanese text correctly.
  const blob = new Blob(['﻿' + historyToCsv(props.entries)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'press-history.csv'
  link.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <section class="rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-200" :aria-label="t('history.title')">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="text-lg font-bold">{{ t('history.title') }}</h2>
      <div class="flex flex-wrap items-center gap-3">
        <input
          v-model="selectedDate"
          type="date"
          class="rounded border border-gray-300 px-3 py-2 text-sm"
          :aria-label="t('history.selectDate')"
        />
        <button
          type="button"
          class="rounded bg-gray-800 px-3 py-2 text-sm font-semibold text-white hover:bg-gray-700 disabled:bg-gray-400"
          :disabled="entries.length === 0"
          @click="exportCsv"
        >
          {{ t('history.export') }}
        </button>
      </div>
    </div>

    <!-- WP7.4: storage warning -->
    <p class="mt-3 rounded bg-yellow-50 p-3 text-sm text-yellow-900 ring-1 ring-yellow-300">
      {{ t('history.warning') }}
    </p>

    <p v-if="entries.length === 0" class="mt-4 text-sm text-gray-600">{{ t('history.none') }}</p>

    <p v-else-if="!selected" class="mt-4 text-sm text-gray-600">{{ t('history.noDate') }}</p>

    <div v-else class="mt-4">
      <p class="text-sm text-gray-600">
        {{ t('history.saved', { time: selected.savedAt.replace('T', ' ').slice(0, 16), status: selected.status }) }}
      </p>

      <p v-if="selected.presses.length === 0" class="mt-3 text-gray-700">
        {{ t('history.noDayData') }}
      </p>

      <div v-else class="mt-3 overflow-x-auto">
        <table class="min-w-full text-left text-sm">
          <thead class="border-b text-gray-600">
            <tr>
              <th class="py-2 pr-4 font-semibold">{{ t('history.press') }}</th>
              <th class="py-2 pr-4 font-semibold">{{ t('history.overall') }}</th>
              <th class="py-2 pr-4 font-semibold">{{ t('history.speedCol') }}</th>
              <th class="py-2 pr-4 font-semibold">{{ t('history.lossCol') }}</th>
              <th class="py-2 font-semibold">{{ t('history.comment') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in selected.presses" :key="p.press" class="border-b align-top">
              <td class="py-2 pr-4 font-semibold">{{ p.press }}</td>
              <td class="py-2 pr-4">
                <JudgmentBadge :style="overallStyle(p.overall)" />
              </td>
              <td class="py-2 pr-4 tabular-nums">
                {{ formatValue(p.speedToday) }} / {{ formatValue(p.speedAverage) }} /
                {{ formatDiff(p.speedDiffPercent) }}
                <JudgmentBadge :style="judgmentStyle(p.speedJudgment)" class="ml-1" />
              </td>
              <td class="py-2 pr-4 tabular-nums">
                {{ formatValue(p.lossToday) }} / {{ formatValue(p.lossAverage) }} /
                {{ formatDiff(p.lossDiffPercent) }}
                <JudgmentBadge :style="judgmentStyle(p.lossJudgment)" class="ml-1" />
              </td>
              <td class="py-2">{{ p.comment ?? '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>
