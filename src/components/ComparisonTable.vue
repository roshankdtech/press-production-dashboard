<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { t } from '../logic/i18n'
import type { DashboardView, PressView } from '../logic/dashboard'
import type { PressGoal } from '../logic/importFile'
import type { DailyRecord } from '../types/records'
import { formatDiff, formatValue } from '../logic/format'
import { barsFor as barsForMonth, monthToDate as monthToDateFor } from '../logic/monthStats'
import { judgmentStyle, overallStyle } from '../logic/judgmentStyle'
import JudgmentBadge from './JudgmentBadge.vue'
import DailyChart from './DailyChart.vue'

const props = defineProps<{ view: DashboardView; goals: PressGoal[]; series: DailyRecord[] }>()

function goalFor(name: string): number | null {
  return props.goals.find((g) => g.press === name)?.speed ?? null
}

function barsFor(name: string) {
  return barsForMonth(props.series, name, props.view.date)
}

function monthToDate(press: PressView) {
  return monthToDateFor(props.series, press.judgment.press, props.view.date, goalFor(press.judgment.press))
}

function chartFor(press: PressView) {
  const name = press.judgment.press
  const bars = barsFor(name)
  const goal = goalFor(name)
  const avg = press.judgment.speed.average
  const width = 640
  const height = 380
  const left = 78
  const right = 20
  const top = 18
  const bottom = 60
  const maxValue = Math.max(...bars.map((b) => b.value), goal ?? 0, avg ?? 0, 1)
  const step = maxValue > 5000 ? 1000 : 500
  const yMax = Math.ceil((maxValue * 1.05) / step) * step
  const y = (v: number) => top + (1 - v / yMax) * (height - top - bottom)
  const slot = bars.length > 0 ? (width - left - right) / bars.length : 0
  const ticks: { y: number; label: string }[] = []
  for (let v = 0; v <= yMax; v += step) {
    ticks.push({ y: y(v), label: v.toLocaleString('ja-JP') })
  }
  return {
    width,
    height,
    left,
    right,
    top,
    bottom,
    ticks,
    baseY: height - bottom,
    bars: bars.map((b, i) => ({
      x: left + i * slot + slot * 0.15,
      y: y(b.value),
      w: slot * 0.7,
      h: height - bottom - y(b.value),
      label: Math.round(b.value).toLocaleString('ja-JP'),
      day: b.day,
      dayX: left + i * slot + slot / 2,
    })),
    hasBudget: goal !== null,
    budgetY: goal !== null ? y(goal) : 0,
    hasAvg: avg !== null,
    avgY: avg !== null ? y(avg) : 0,
  }
}

function formatPercent(value: number | null): string {
  return value === null ? '—' : formatValue(value)
}

function formatInt(value: number | null): string {
  return value === null ? '—' : Math.round(value).toLocaleString('ja-JP')
}

const pressRows = computed(() => props.view.presses)

/** The press whose chart is enlarged, by name. Null when the pop-up is closed. */
const enlarged = ref<string | null>(null)
const enlargedPress = computed<PressView | null>(
  () => props.view.presses.find((p) => p.judgment.press === enlarged.value) ?? null,
)

function onKey(event: KeyboardEvent): void {
  if (event.key === 'Escape') enlarged.value = null
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <section class="space-y-4" :aria-label="t('compare.aria')">
    <p class="text-xl text-slate-400">{{ view.date }} · {{ t('summary.updated', { time: view.updatedAt }) }}</p>

    <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
      <article
        v-for="press in pressRows"
        :key="press.judgment.press"
        class="flex flex-col gap-4 rounded-xl border-2 p-4 shadow-sm"
        :class="overallStyle(press.judgment.overall).cardClass"
        :aria-label="t('card.production', { press: press.judgment.press })"
        data-testid="press-card"
      >
        <header class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-4xl font-bold">{{ press.judgment.press }}</h2>
          <JudgmentBadge :style="overallStyle(press.judgment.overall)" class="!text-xl" />
        </header>

        <p v-if="!press.judgment.hasTodayData" class="text-2xl font-semibold text-slate-300" data-testid="press-waiting">
          {{ t('main.waiting') }}
        </p>

        <template v-else>
          <p v-if="press.judgment.cautious" class="text-lg text-slate-300">{{ t('card.cautious') }}</p>

          <!-- Three summary boxes: production, loss, month to date -->
          <div class="grid grid-cols-1 gap-3">
            <div class="rounded-xl border border-slate-600 bg-slate-900/40 p-4">
              <p class="text-base text-slate-300">{{ t('dash.todayProd') }}</p>
              <p class="text-5xl font-bold tabular-nums" data-testid="today-production">{{ formatInt(press.judgment.speed.today) }}</p>
              <p class="mt-1 text-base text-slate-200">
                {{ formatDiff(press.judgment.speed.diffPercent) }}
                {{ t('dash.vsAvg', { value: formatInt(press.judgment.speed.average) }) }}
              </p>
              <JudgmentBadge :style="judgmentStyle(press.judgment.speed.judgment)" class="mt-2 !text-base" />
            </div>

            <div class="rounded-xl border border-slate-600 bg-slate-900/40 p-4">
              <p class="text-base text-slate-300">{{ t('dash.todayLoss') }}</p>
              <p class="text-5xl font-bold tabular-nums" data-testid="today-loss">{{ formatPercent(press.judgment.loss.today) }}%</p>
              <p class="mt-1 text-base text-slate-200">
                {{ formatDiff(press.judgment.loss.diffPercent) }}
                {{ t('dash.vsAvg', { value: formatPercent(press.judgment.loss.average) }) }}%
              </p>
              <JudgmentBadge :style="judgmentStyle(press.judgment.loss.judgment)" class="mt-2 !text-base" />
            </div>

            <div class="rounded-xl border border-slate-600 bg-slate-900/40 p-4">
              <p class="text-base text-slate-300">{{ t('dash.mtd') }}</p>
              <p class="text-4xl font-bold tabular-nums" data-testid="month-to-date">
                {{ monthToDate(press).days > 0 ? formatInt(monthToDate(press).total) : '—' }}
              </p>
              <p class="mt-1 text-base text-slate-200" v-if="monthToDate(press).percent !== null">
                {{ t('dash.budgetRatio', {
                  pct: formatPercent(monthToDate(press).percent),
                  needed: monthToDate(press).needed === null ? '—' : formatInt(monthToDate(press).needed),
                  days: monthToDate(press).remaining,
                }) }}
              </p>
            </div>
          </div>

          <!-- Comment -->
          <div class="rounded-xl border border-slate-600 bg-slate-900/40 p-4">
            <p class="text-base text-slate-300">{{ t('dash.comment') }}</p>
            <p class="mt-2 text-2xl font-bold leading-snug" data-testid="speed-comment">
              {{ press.comments.speed ?? t('card.noComment') }}
            </p>
            <p class="mt-2 text-xl font-semibold leading-snug text-slate-200" data-testid="loss-comment">
              {{ press.comments.loss ?? t('card.noComment') }}
            </p>
          </div>

          <!-- Daily production chart -->
          <div v-if="chartFor(press).bars.length > 0" class="rounded-xl border border-slate-600 bg-slate-900/40 p-4" data-testid="press-chart">
            <p class="text-base text-slate-300">{{ t('dash.chart') }}</p>
            <div class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-200">
              <span>■ {{ t('dash.legendDaily') }}</span>
              <span v-if="goalFor(press.judgment.press) !== null">┅ {{ t('dash.legendBudget', { value: formatInt(goalFor(press.judgment.press)) }) }}</span>
              <span v-if="press.judgment.speed.average !== null">━ {{ t('dash.legendAvg', { value: formatInt(press.judgment.speed.average) }) }}</span>
            </div>
            <div class="mt-3 cursor-zoom-in rounded-lg hover:ring-2 hover:ring-blue-400" :title="t('dash.enlarge')" data-testid="chart-open" @click="enlarged = press.judgment.press">
              <DailyChart v-if="chartFor(press).bars.length > 0" :chart="chartFor(press)" />
            </div>
          </div>
        </template>

        <footer class="mt-auto text-sm text-slate-400">{{ t('card.updated', { time: view.updatedAt }) }}</footer>
      </article>
    </div>

    <p v-if="view.presses.length === 0" class="text-2xl text-slate-300" data-testid="comparison-empty">{{ t('compare.noComplete') }}</p>

    <!-- Enlarged chart: click outside, the × button, or Esc to close -->
    <div
      v-if="enlargedPress"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      data-testid="chart-modal"
      @click.self="enlarged = null"
    >
      <div class="w-full max-w-[96vw] rounded-xl border border-slate-600 bg-slate-900 p-6 shadow-2xl">
        <div class="flex items-start justify-between gap-4">
          <div>
            <p class="text-2xl font-bold">{{ enlargedPress.judgment.press }}</p>
            <p class="text-base text-slate-300">{{ t('dash.chart') }}</p>
          </div>
          <button
            type="button"
            class="rounded-lg border border-slate-500 bg-slate-800 px-4 py-2 text-xl font-bold text-slate-100 hover:bg-slate-700"
            :aria-label="t('dash.close')"
            data-testid="chart-close"
            @click="enlarged = null"
          >×</button>
        </div>
        <div class="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-lg text-slate-100">
          <span>■ {{ t('dash.legendDaily') }}</span>
          <span v-if="goalFor(enlargedPress.judgment.press) !== null">┅ {{ t('dash.legendBudget', { value: formatInt(goalFor(enlargedPress.judgment.press)) }) }}</span>
          <span v-if="enlargedPress.judgment.speed.average !== null">━ {{ t('dash.legendAvg', { value: formatInt(enlargedPress.judgment.speed.average) }) }}</span>
        </div>
        <DailyChart class="mt-4" :chart="chartFor(enlargedPress)" />
      </div>
    </div>
  </section>
</template>
