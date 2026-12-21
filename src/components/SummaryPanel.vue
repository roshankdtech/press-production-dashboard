<script setup lang="ts">
import { t } from '../logic/i18n'
import { computed, ref } from 'vue'
import type { DashboardView, PressView } from '../logic/dashboard'
import type { PressGoal } from '../logic/importFile'
import type { DailyRecord } from '../types/records'
import { formatDiff, formatValue } from '../logic/format'
import { judgmentStyle } from '../logic/judgmentStyle'
import { monthToDate } from '../logic/monthStats'
import JudgmentBadge from './JudgmentBadge.vue'

const props = defineProps<{ view: DashboardView; goals: PressGoal[]; series: DailyRecord[] }>()

/** The table can be shown or hidden. It starts collapsed when the page opens. */
const expanded = ref(false)

function goalFor(name: string): number | null {
  return props.goals.find((g) => g.press === name)?.speed ?? null
}

function int(value: number | null): string {
  return value === null ? '—' : Math.round(value).toLocaleString('ja-JP')
}

function pct(value: number | null): string {
  return value === null ? '—' : formatValue(value)
}

/** One row per measure; each press gives one cell. */
const rows = computed(() => {
  const presses: PressView[] = props.view.presses
  const mtd = (p: PressView) => monthToDate(props.series, p.judgment.press, props.view.date, goalFor(p.judgment.press))
  return [
    { key: 'today', label: t('dash.todayProd'), cells: presses.map((p) => int(p.judgment.speed.today)) },
    { key: 'avg', label: t('dash.avgProd'), cells: presses.map((p) => int(p.judgment.speed.average)) },
    { key: 'diff', label: t('metric.diff'), cells: presses.map((p) => formatDiff(p.judgment.speed.diffPercent)) },
    { key: 'judge', label: t('compare.result'), judgments: presses.map((p) => p.judgment.speed.judgment) },
    { key: 'lossToday', label: t('dash.todayLoss'), cells: presses.map((p) => pct(p.judgment.loss.today) + (p.judgment.loss.today === null ? '' : '%')) },
    { key: 'lossAvg', label: t('dash.avgLoss'), cells: presses.map((p) => pct(p.judgment.loss.average) + (p.judgment.loss.average === null ? '' : '%')) },
    { key: 'lossDiff', label: t('metric.diff'), cells: presses.map((p) => formatDiff(p.judgment.loss.diffPercent)) },
    { key: 'lossJudge', label: t('compare.result'), judgments: presses.map((p) => p.judgment.loss.judgment) },
    { key: 'goal', label: t('goal.title'), cells: presses.map((p) => int(goalFor(p.judgment.press))) },
    { key: 'mtd', label: t('dash.mtd'), cells: presses.map((p) => int(mtd(p).days > 0 ? mtd(p).total : null)) },
    { key: 'budget', label: t('summary.budgetRatio'), cells: presses.map((p) => (mtd(p).percent === null ? '—' : pct(mtd(p).percent) + '%')) },
    { key: 'needed', label: t('summary.needed'), cells: presses.map((p) => int(mtd(p).needed)) },
  ]
})

function judgeStyle(j: Parameters<typeof judgmentStyle>[0]) {
  return judgmentStyle(j)
}
</script>

<template>
  <section class="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-700" :aria-label="t('summary.aria')">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <button
        type="button"
        class="flex items-center gap-3 text-left"
        :aria-expanded="expanded"
        data-testid="summary-toggle"
        @click="expanded = !expanded"
      >
        <span class="text-xl" aria-hidden="true">{{ expanded ? '▼' : '▶' }}</span>
        <span class="text-2xl font-bold">{{ t('summary.title') }}</span>
      </button>
      <p class="text-lg text-slate-400">{{ view.date }} · {{ t('summary.updated', { time: view.updatedAt }) }}</p>
    </div>

    <div v-if="expanded" class="mt-3 overflow-x-auto">
      <table class="min-w-full text-left text-lg" data-testid="summary-table">
        <thead class="border-b-2 border-slate-600 text-slate-300">
          <tr>
            <th class="py-2 pr-6 font-bold"></th>
            <th v-for="press in view.presses" :key="press.judgment.press" class="py-2 pr-6 text-xl font-bold text-slate-100">
              {{ press.judgment.press }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.key" class="border-b border-slate-700">
            <td class="py-2 pr-6 font-semibold text-slate-200">{{ row.label }}</td>
            <template v-if="row.judgments">
              <td v-for="(j, i) in row.judgments" :key="i" class="py-2 pr-6">
                <JudgmentBadge :style="judgeStyle(j)" />
              </td>
            </template>
            <template v-else>
              <td v-for="(cell, i) in row.cells" :key="i" class="py-2 pr-6 text-xl font-bold tabular-nums text-slate-100">
                {{ cell }}
              </td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
