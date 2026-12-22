<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CircleCheck, Clock, Minus, TriangleAlert, TrendingDown, TrendingUp } from 'lucide-vue-next'
import { t } from '../logic/i18n'
import type { DashboardView, PressView } from '../logic/dashboard'
import type { PressGoal } from '../logic/importFile'
import type { DailyRecord } from '../types/records'
import { monthToDate as monthToDateFor } from '../logic/monthStats'

const props = defineProps<{ view: DashboardView; goals: PressGoal[]; series: DailyRecord[] }>()

const presses = computed(() => props.view.presses)
const selected = ref('')
watch(
  presses,
  (list) => {
    if (!list.some((p) => p.judgment.press === selected.value)) selected.value = list[0]?.judgment.press ?? ''
  },
  { immediate: true },
)

const current = computed<PressView | null>(
  () => presses.value.find((p) => p.judgment.press === selected.value) ?? null,
)

function goalFor(name: string): number | null {
  return props.goals.find((g) => g.press === name)?.speed ?? null
}

/** Month to date for the selected press: average m²/h, budget use, and average loss. */
const month = computed(() => {
  const p = current.value
  if (!p) return null
  const name = p.judgment.press
  const goal = goalFor(name)
  const mtd = monthToDateFor(props.series, name, props.view.date, goal)
  const losses = props.series
    .filter((r) => r.press === name && r.date <= props.view.date && r.lossRatePercent !== null)
    .map((r) => r.lossRatePercent as number)
  const sheetValues = props.series
    .filter((r) => r.press === name && r.date <= props.view.date && r.sheetsPerMinute != null)
    .map((r) => r.sheetsPerMinute as number)
  return {
    goal,
    days: mtd.days,
    avgSheets: sheetValues.length > 0 ? sheetValues.reduce((a, b) => a + b, 0) / sheetValues.length : null,
    avgSpeed: mtd.days > 0 ? mtd.total / mtd.days : null,
    percent: mtd.percent,
    needed: mtd.needed,
    remaining: mtd.remaining,
    avgLoss: losses.length > 0 ? losses.reduce((a, b) => a + b, 0) / losses.length : null,
  }
})

/** Reference rules: Area above/below the monthly average; Speed slower/faster; Loss higher/lower. Null when no data. */
const areaUp = computed<boolean | null>(() => {
  const r = current.value?.judgment.speed
  if (!r || r.today === null || r.average === null) return null
  return r.today >= r.average
})
const sheetsSlow = computed<boolean | null>(() => {
  const today = current.value?.judgment.sheetsPerMinute ?? null
  const avg = month.value?.avgSheets ?? null
  if (today === null || avg === null) return null
  return today < avg
})
const lossHigh = computed<boolean | null>(() => {
  const r = current.value?.judgment.loss
  if (!r || r.today === null || r.average === null) return null
  return r.today > r.average
})

/**
 * Display only: the date one day before today's system date (the production day shown in the table).
 * The calculations still use the report date.
 */
const displayIso = computed(() => {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
})

/**
 * Status icon for a Today tile, from the reference table:
 * within ±3% of average → minus; up/down for Area and Speed; Loss lower → check, higher → alert.
 */
const WITHIN_PERCENT = 3
function trendIcon(diff: number | null, kind: 'trend' | 'loss') {
  if (diff === null) return null
  if (Math.abs(diff) <= WITHIN_PERCENT) return Minus
  if (kind === 'trend') return diff > 0 ? TrendingUp : TrendingDown
  return diff < 0 ? CircleCheck : TriangleAlert
}
/** Colour for each situation: green = good, amber = below average, red = loss too high, grey = within ±3%. */
function toneFor(diff: number | null, kind: 'trend' | 'loss'): string {
  if (diff === null || Math.abs(diff) <= WITHIN_PERCENT) return 'text-gray-500'
  if (kind === 'trend') return diff > 0 ? 'text-emerald-600' : 'text-amber-600'
  return diff < 0 ? 'text-emerald-600' : 'text-red-600'
}
const areaTone = computed(() => toneFor(current.value?.judgment.speed.diffPercent ?? null, 'trend'))
const speedTone = computed(() => toneFor(sheetDiff.value, 'trend'))
const lossTone = computed(() => toneFor(current.value?.judgment.loss.diffPercent ?? null, 'loss'))

const areaIcon = computed(() => trendIcon(current.value?.judgment.speed.diffPercent ?? null, 'trend'))
const speedIcon = computed(() => trendIcon(sheetDiff.value, 'trend'))
const lossIcon = computed(() => trendIcon(current.value?.judgment.loss.diffPercent ?? null, 'loss'))

const sheetDiff = computed<number | null>(() => {
  const today = current.value?.judgment.sheetsPerMinute ?? null
  const avg = month.value?.avgSheets ?? null
  return today === null || avg === null || avg === 0 ? null : ((today - avg) / avg) * 100
})

function fmtInt(value: number | null): string {
  return value === null ? '—' : Math.round(value).toLocaleString('ja-JP')
}
function fmtSheets(value: number | null): string {
  return value === null ? '—' : value.toFixed(1)
}
function fmtLoss(value: number | null): string {
  return value === null ? '—' : value.toFixed(2)
}
function signed(value: number | null): string {
  if (value === null) return '—'
  return (value >= 0 ? '+' : '') + value.toFixed(1) + '%'
}
function barWidth(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '0%'
  return Math.max(0, Math.min(100, value)).toFixed(1) + '%'
}
function resultText(today: number | null, average: number | null, diff: number | null, digits: number): string {
  const f = (v: number | null) => (v === null ? '—' : digits === 0 ? fmtInt(v) : v.toFixed(digits))
  return `${f(today)} ${t('dash.vsTodayText')} ${f(average)} · ${signed(diff)}`
}
</script>

<template>
  <section class="space-y-4" :aria-label="t('compare.aria')">
    <header class="flex flex-wrap items-center gap-3">
      <h2 class="flex items-center gap-2 text-3xl font-semibold text-gray-900">
        <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="#1d1d1f" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="3 17 9 11 13 15 21 7" />
          <polyline points="14 7 21 7 21 14" />
        </svg>
        {{ t('dash.heading') }}
      </h2>
      <label class="text-lg text-gray-500">
        {{ t('dash.pressSelect') }}:
        <select v-model="selected" class="ml-1 rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-lg text-gray-900" data-testid="press-select">
          <option v-for="p in presses" :key="p.judgment.press" :value="p.judgment.press">{{ p.judgment.press }}</option>
        </select>
      </label>
      <span class="ml-auto text-lg text-gray-500">{{ displayIso }} · {{ t('summary.updated', { time: view.updatedAt }) }}</span>
    </header>

    <p v-if="!current" class="rounded-xl border border-gray-200 bg-white p-6 text-2xl text-gray-600" data-testid="comparison-empty">
      {{ t('compare.noComplete') }}
    </p>

    <template v-else>
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <!-- Today -->
        <section class="rounded-2xl border border-gray-200 bg-white p-4" data-testid="today-panel">
          <h3 class="flex items-baseline gap-2 text-xl font-semibold text-gray-900">
            {{ t('dash.today') }} <small class="text-base font-normal text-gray-500">{{ t('dash.todaySub') }}</small>
          </h3>
          <p v-if="!current.judgment.hasTodayData" class="mt-3 flex items-center gap-2 text-gray-600"><Clock class="h-6 w-6" aria-hidden="true" data-testid="waiting-icon" />{{ t('main.waiting') }}</p>
          <div v-else class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div class="rounded-xl bg-gray-50 p-3">
              <div class="text-base text-gray-500"><span>{{ t('dash.todayProd') }}</span></div>
              <div class="mt-1 text-4xl font-semibold text-gray-900">{{ fmtInt(current.judgment.speed.today) }} <span class="text-lg font-normal">m²/h</span></div>
              <div class="text-base text-gray-500">{{ t('dash.vsAvg', { value: fmtInt(current.judgment.speed.average) }) }}</div>
              <div class="mt-2 h-1.5 overflow-hidden rounded bg-gray-200"><i class="block h-full bg-teal-500" :style="{ width: barWidth(current.judgment.speed.average ? (current.judgment.speed.today ?? 0) / current.judgment.speed.average * 100 : null) }" /></div>
            </div>
            <div class="rounded-xl bg-gray-50 p-3" data-testid="sheet-speed">
              <div class="text-base text-gray-500"><span>{{ t('dash.speedSheets') }}</span></div>
              <div class="mt-1 text-4xl font-semibold text-gray-900">{{ fmtSheets(current.judgment.sheetsPerMinute ?? null) }} <span class="text-lg font-normal">{{ t('unit.sheetsMin') }}</span></div>
            </div>
            <div class="rounded-xl bg-gray-50 p-3">
              <div class="text-base text-gray-500"><span>{{ t('dash.todayLoss') }}</span></div>
              <div class="mt-1 text-4xl font-semibold text-gray-900">{{ fmtLoss(current.judgment.loss.today) }} <span class="text-lg font-normal">%</span></div>
            </div>
          </div>
        </section>

        <!-- Month -->
        <section class="rounded-2xl border border-gray-200 bg-white p-4" data-testid="month-panel">
          <p class="mt-1 text-xl font-semibold text-gray-900" data-testid="mtd-upto">{{ t('dash.mtdUpTo') }}</p>
          <div v-if="month" class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div class="rounded-xl bg-gray-50 p-3">
              <div class="text-base text-gray-500">{{ t('dash.avgProdMonth') }}</div>
              <div class="mt-1 text-4xl font-semibold text-gray-900">{{ fmtInt(month.avgSpeed) }} <span class="text-lg font-normal">m²/h</span></div>
              <div class="mt-2 h-1.5 overflow-hidden rounded bg-gray-200"><i class="block h-full bg-teal-500" :style="{ width: barWidth(month.percent) }" /></div>
              <div class="mt-1 flex justify-between text-[11px] text-gray-500">
                <span>{{ month.percent === null ? '—' : month.percent.toFixed(1) + '%' }}</span>
                <span v-if="month.goal !== null">{{ t('dash.legendBudget', { value: fmtInt(month.goal) }) }}</span>
              </div>
            </div>
            <div class="rounded-xl bg-gray-50 p-3" data-testid="month-sheets">
              <div class="text-base text-gray-500">{{ t('dash.speedSheetsMonth') }}</div>
              <div class="mt-1 text-4xl font-semibold text-gray-900">{{ fmtSheets(month.avgSheets) }} <span class="text-lg font-normal">{{ t('unit.sheetsMin') }}</span></div>
              <div class="text-base text-gray-500">{{ t('dash.speedSheetsMonthSub') }}</div>
            </div>
            <div class="rounded-xl bg-gray-50 p-3">
              <div class="text-base text-gray-500">{{ t('dash.avgLossMonth') }}</div>
              <div class="mt-1 text-4xl font-semibold text-gray-900">{{ fmtLoss(month.avgLoss) }} <span class="text-lg font-normal">%</span></div>
              <div class="mt-2 text-base text-gray-500">{{ t('summary.needed') }}: {{ fmtInt(month.needed) }} m²/h · {{ month.remaining ?? '—' }}</div>
            </div>
          </div>
        </section>
      </div>

      <!-- Comparison -->
      <section class="rounded-2xl border border-gray-200 bg-white p-4" data-testid="comparison-block">
        <h3 class="text-xl font-semibold text-gray-900">{{ t('dash.compareTitle') }}</h3>
        <p v-if="current.judgment.cautious" class="mt-1 text-lg text-amber-700">{{ t('card.cautious') }}</p>

        <div class="mt-3 grid grid-cols-1 gap-3 md:grid-cols-[220px_1fr]">
          <div class="rounded-xl border border-gray-200 p-3">
            <div class="flex flex-wrap items-center gap-2 font-semibold text-gray-900">
              <component v-if="areaIcon" :is="areaIcon" class="h-6 w-6" :class="areaTone" aria-hidden="true" data-testid="area-icon" />
              {{ t('dash.productionRow') }}
              <span v-if="areaUp !== null" class="rounded-full px-2 py-0.5 text-base font-medium" :class="areaUp ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'" data-testid="area-chip">{{ areaUp ? t('cmpRef.areaUp') : t('cmpRef.areaDown') }}</span>
            </div>
            <div class="mt-1 text-base text-gray-500" data-testid="production-result">{{ resultText(current.judgment.speed.today, current.judgment.speed.average, current.judgment.speed.diffPercent, 0) }}</div>
          </div>
          <p class="self-center text-xl text-gray-800" data-testid="area-comment">{{ areaUp === null ? t('card.noComment') : areaUp ? t('cmpRef.areaUpText') : t('cmpRef.areaDownText') }}</p>
        </div>

        <div class="mt-3 grid grid-cols-1 gap-3 md:grid-cols-[220px_1fr]">
          <div class="rounded-xl border border-gray-200 p-3">
            <div class="flex flex-wrap items-center gap-2 font-semibold text-gray-900">
              <component v-if="speedIcon" :is="speedIcon" class="h-6 w-6" :class="speedTone" aria-hidden="true" data-testid="speed-icon" />
              {{ t('dash.speedRow') }}
              <span v-if="sheetsSlow !== null" class="rounded-full px-2 py-0.5 text-base font-medium" :class="sheetsSlow ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'" data-testid="speed-chip">{{ sheetsSlow ? t('cmpRef.speedSlow') : t('cmpRef.speedFast') }}</span>
            </div>
            <div class="mt-1 text-base text-gray-500" data-testid="sheet-result">{{ fmtSheets(current.judgment.sheetsPerMinute ?? null) }} {{ t('dash.vsTodayText') }} {{ fmtSheets(month?.avgSheets ?? null) }} · {{ signed(sheetDiff) }}</div>
          </div>
          <p class="self-center text-xl text-gray-800" data-testid="speed-comment">{{ sheetsSlow === null ? t('card.noComment') : sheetsSlow ? t('cmpRef.speedSlowText') : t('cmpRef.speedFastText') }}</p>
        </div>

        <div class="mt-3 grid grid-cols-1 gap-3 md:grid-cols-[220px_1fr]">
          <div class="rounded-xl border border-gray-200 p-3">
            <div class="flex flex-wrap items-center gap-2 font-semibold text-gray-900">
              <component v-if="lossIcon" :is="lossIcon" class="h-6 w-6" :class="lossTone" aria-hidden="true" data-testid="loss-icon" />
              {{ t('dash.lossRow') }}
              <span v-if="lossHigh !== null" class="rounded-full px-2 py-0.5 text-base font-medium" :class="lossHigh ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'" data-testid="loss-chip">{{ lossHigh ? t('cmpRef.lossHigh') : t('cmpRef.lossLow') }}</span>
            </div>
            <div class="mt-1 text-base text-gray-500" data-testid="loss-result">{{ resultText(current.judgment.loss.today, current.judgment.loss.average, current.judgment.loss.diffPercent, 2) }}</div>
          </div>
          <p class="self-center text-xl text-gray-800" data-testid="loss-comment">{{ lossHigh === null ? t('card.noComment') : lossHigh ? t('cmpRef.lossHighText') : t('cmpRef.lossLowText') }}</p>
        </div>

      </section>
    </template>
  </section>
</template>
