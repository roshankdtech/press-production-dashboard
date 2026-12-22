<script setup lang="ts">
import { t } from '../logic/i18n'
import { computed, ref } from 'vue'
import type { HistoryEntry, HistoryPress } from '../logic/historyStore'
import { comparisonCsv, resultWords } from '../logic/historyStore'
import { formatDiff, formatValue } from '../logic/format'

const props = defineProps<{ entries: HistoryEntry[] }>()

/** The dates typed in the boxes. The list changes only when Search is pressed. */
const fromDate = ref('')
const toDate = ref('')
const applied = ref({ from: '', to: '' })

function search(): void {
  applied.value = { from: fromDate.value, to: toDate.value }
}

function clearRange(): void {
  fromDate.value = ''
  toDate.value = ''
  applied.value = { from: '', to: '' }
}

function inRange(date: string): boolean {
  const { from, to } = applied.value
  return (!from || date >= from) && (!to || date <= to)
}

/** Entries in the chosen range, latest date first. */
const shownEntries = computed(() =>
  props.entries
    .filter((e) => inRange(e.date))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
)

/** Only complete speed and loss comparisons, the same rule as the dashboard. No press names. */
function isComplete(p: HistoryPress): boolean {
  return p.speedToday !== null && p.speedAverage !== null && p.lossToday !== null && p.lossAverage !== null
}

interface Row {
  date: string
  press: HistoryPress
  words: ReturnType<typeof resultWords>
}

const rows = computed<Row[]>(() =>
  shownEntries.value.flatMap((e) =>
    e.presses.filter(isComplete).map((press) => ({ date: e.date, press, words: resultWords(press, e.date) })),
  ),
)

function intText(value: number | null): string {
  return value === null ? '—' : Math.round(value).toLocaleString('ja-JP')
}
function oneDecimal(value: number | null): string {
  return value === null ? '—' : value.toFixed(1)
}
function areaWord(up: boolean | null): string {
  return up === null ? '—' : up ? t('cmpRef.areaUp') : t('cmpRef.areaDown')
}
function speedWord(slow: boolean | null): string {
  return slow === null ? '—' : slow ? t('cmpRef.speedSlow') : t('cmpRef.speedFast')
}
function lossWord(high: boolean | null): string {
  return high === null ? '—' : high ? t('cmpRef.lossHigh') : t('cmpRef.lossLow')
}

function exportCsv() {
  // BOM at the start so Excel opens the Japanese text correctly. Exports the rows shown.
  const blob = new Blob(['﻿' + comparisonCsv(shownEntries.value)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'press-history.csv'
  link.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <section class="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-700" :aria-label="t('history.title')">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <h2 class="text-2xl font-bold">{{ t('history.title') }}</h2>
      <div class="flex flex-wrap items-end gap-3">
        <label class="text-sm font-semibold text-slate-200">
          {{ t('history.from') }}
          <input
            v-model="fromDate"
            type="date"
            class="mt-1 block rounded border border-slate-500 bg-slate-900 px-3 py-2 text-base text-slate-100 [color-scheme:dark]"
            data-testid="history-from"
          />
        </label>
        <label class="text-sm font-semibold text-slate-200">
          {{ t('history.to') }}
          <input
            v-model="toDate"
            type="date"
            class="mt-1 block rounded border border-slate-500 bg-slate-900 px-3 py-2 text-base text-slate-100 [color-scheme:dark]"
            data-testid="history-to"
          />
        </label>
        <button
          type="button"
          class="rounded bg-blue-600 px-4 py-2 text-base font-semibold text-white shadow-sm hover:bg-blue-500"
          data-testid="history-search"
          @click="search"
        >
          {{ t('history.search') }}
        </button>
        <button
          type="button"
          class="rounded border border-slate-500 bg-slate-700 px-4 py-2 text-base text-slate-100 hover:bg-slate-600"
          @click="clearRange"
        >
          {{ t('history.clear') }}
        </button>
        <button
          type="button"
          class="rounded bg-blue-600 px-4 py-2 text-base font-semibold text-white shadow-sm hover:bg-blue-500 disabled:bg-slate-600 disabled:text-slate-300"
          :disabled="rows.length === 0"
          @click="exportCsv"
        >
          {{ t('history.export') }}
        </button>
      </div>
    </div>

    <!-- Storage warning -->
    <p class="mt-3 rounded bg-yellow-50 p-3 text-sm text-yellow-900 ring-1 ring-yellow-300">
      {{ t('history.warning') }}
    </p>

    <p v-if="entries.length === 0" class="mt-4 text-sm text-slate-300">{{ t('history.none') }}</p>
    <p v-else-if="rows.length === 0" class="mt-4 text-sm text-slate-300" data-testid="history-empty">{{ t('history.noMatch') }}</p>

    <div v-else class="mt-3 overflow-x-auto">
      <table class="min-w-full whitespace-nowrap text-left text-lg" data-testid="history-table">
        <thead class="border-b border-slate-600 text-slate-300">
          <tr>
            <th class="py-2 pr-4 font-semibold">{{ t('history.dateCol') }}</th>
            <th class="py-2 pr-4 font-semibold">{{ t('compare.press') }}</th>
            <th class="py-2 pr-4 font-semibold">{{ t('dash.todayProd') }}</th>
            <th class="py-2 pr-4 font-semibold">{{ t('dash.avgProd') }}</th>
            <th class="py-2 pr-4 font-semibold">{{ t('metric.diff') }}</th>
            <th class="py-2 pr-6 font-semibold">{{ t('compare.result') }}</th>
            <th class="py-2 pr-4 font-semibold">{{ t('dash.speedSheets') }}</th>
            <th class="py-2 pr-4 font-semibold">{{ t('dash.speedSheetsMonth') }}</th>
            <th class="py-2 pr-4 font-semibold">{{ t('metric.diff') }}</th>
            <th class="py-2 pr-6 font-semibold">{{ t('compare.result') }}</th>
            <th class="py-2 pr-4 font-semibold">{{ t('dash.todayLoss') }}</th>
            <th class="py-2 pr-4 font-semibold">{{ t('dash.avgLoss') }}</th>
            <th class="py-2 pr-4 font-semibold">{{ t('metric.diff') }}</th>
            <th class="py-2 font-semibold">{{ t('compare.result') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, index) in rows" :key="index" class="border-b border-slate-700">
            <td class="py-2 pr-4 font-semibold">{{ row.date }}</td>
            <td class="py-2 pr-4 font-semibold">{{ row.press.press }}</td>
            <td class="py-2 pr-4 tabular-nums">{{ intText(row.press.speedToday) }}</td>
            <td class="py-2 pr-4 tabular-nums">{{ intText(row.press.speedAverage) }}</td>
            <td class="py-2 pr-4 tabular-nums">{{ formatDiff(row.press.speedDiffPercent) }}</td>
            <td class="py-2 pr-6">{{ areaWord(row.words.areaUp) }}</td>
            <td class="py-2 pr-4 tabular-nums">{{ oneDecimal(row.press.sheetSpeedToday ?? null) }}</td>
            <td class="py-2 pr-4 tabular-nums">{{ oneDecimal(row.words.sheetsAverage) }}</td>
            <td class="py-2 pr-4 tabular-nums">{{ formatDiff(row.words.sheetsDiffPercent) }}</td>
            <td class="py-2 pr-6">{{ speedWord(row.words.speedSlow) }}</td>
            <td class="py-2 pr-4 tabular-nums">{{ formatValue(row.press.lossToday) }}%</td>
            <td class="py-2 pr-4 tabular-nums">{{ formatValue(row.press.lossAverage) }}%</td>
            <td class="py-2 pr-4 tabular-nums">{{ formatDiff(row.press.lossDiffPercent) }}</td>
            <td class="py-2">{{ lossWord(row.words.lossHigh) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
