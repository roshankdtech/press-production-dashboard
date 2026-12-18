<script setup lang="ts">
import { t } from '../logic/i18n'
import { computed } from 'vue'
import type { DashboardView, PressView } from '../logic/dashboard'
import type { Judgment } from '../types/config'

const props = defineProps<{ view: DashboardView }>()

/** Only complete speed and loss comparisons are counted, the same rule as the comparison boxes. */
const complete = computed<PressView[]>(() =>
  props.view.presses.filter(({ judgment: j }) =>
    j.speed.today !== null && j.speed.average !== null && j.loss.today !== null && j.loss.average !== null,
  ),
)

interface Counts {
  good: number
  onPar: number
  attention: number
  check: number
  underReview: number
}

function count(judgments: Judgment[]): Counts {
  const c: Counts = { good: 0, onPar: 0, attention: 0, check: 0, underReview: 0 }
  for (const j of judgments) {
    if (j === 'good') c.good++
    else if (j === 'on_par') c.onPar++
    else if (j === 'needs_attention') c.attention++
    else if (j === 'to_be_checked') c.check++
    else c.underReview++
  }
  return c
}

const rows = computed(() => [
  { label: t('metric.speed'), counts: count(complete.value.map((p) => p.judgment.speed.judgment)) },
  { label: t('metric.loss'), counts: count(complete.value.map((p) => p.judgment.loss.judgment)) },
])
</script>

<template>
  <section class="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-700" :aria-label="t('summary.aria')">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 class="text-2xl font-bold">{{ t('summary.title') }}</h2>
      <p class="text-lg text-slate-400">{{ view.date }} · {{ t('summary.updated', { time: view.updatedAt }) }}</p>
    </div>

    <div class="mt-3 overflow-x-auto">
      <table class="min-w-full text-left text-lg" data-testid="summary-table">
        <thead class="border-b-2 border-slate-600 text-slate-300">
          <tr>
            <th class="py-2 pr-6 font-bold"></th>
            <th class="py-2 pr-6 font-bold text-blue-400">{{ t('summary.good') }}</th>
            <th class="py-2 pr-6 font-bold text-slate-200">{{ t('summary.onPar') }}</th>
            <th class="py-2 pr-6 font-bold text-yellow-400">{{ t('summary.attention') }}</th>
            <th class="py-2 pr-6 font-bold text-red-400">{{ t('summary.check') }}</th>
            <th class="py-2 font-bold text-slate-400">{{ t('summary.underReview') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.label" class="border-b border-slate-700">
            <td class="py-3 pr-6 font-bold">{{ row.label }}</td>
            <td class="py-3 pr-6 text-3xl font-bold tabular-nums text-blue-400">{{ row.counts.good }}</td>
            <td class="py-3 pr-6 text-3xl font-bold tabular-nums text-slate-200">{{ row.counts.onPar }}</td>
            <td class="py-3 pr-6 text-3xl font-bold tabular-nums text-yellow-400">{{ row.counts.attention }}</td>
            <td class="py-3 pr-6 text-3xl font-bold tabular-nums text-red-400">{{ row.counts.check }}</td>
            <td class="py-3 text-3xl font-bold tabular-nums text-slate-400">{{ row.counts.underReview }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
