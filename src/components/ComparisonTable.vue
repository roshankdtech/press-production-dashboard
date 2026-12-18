<script setup lang="ts">
import { computed } from 'vue'
import { t } from '../logic/i18n'
import type { DashboardView, PressView } from '../logic/dashboard'
import { formatDiff, formatValue } from '../logic/format'
import { judgmentStyle } from '../logic/judgmentStyle'
import JudgmentBadge from './JudgmentBadge.vue'

const props = defineProps<{ view: DashboardView }>()

/** Only rows where speed and loss are both complete (today and monthly average). */
const complete = computed<PressView[]>(() =>
  props.view.presses.filter(({ judgment: j }) =>
    j.speed.today !== null && j.speed.average !== null && j.loss.today !== null && j.loss.average !== null,
  ),
)
</script>

<template>
  <section class="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-700" :aria-label="t('compare.aria')">
    <h2 class="text-3xl font-bold">{{ t('compare.title') }}</h2>
    <p class="text-xl text-slate-400">{{ view.date }} · {{ t('summary.updated', { time: view.updatedAt }) }}</p>

    <div v-if="complete.length > 0" class="mt-4 space-y-6">
      <div v-for="(press, index) in complete" :key="index" class="space-y-4" data-testid="comparison-table">
        <div class="grid gap-4 md:grid-cols-2">
          <!-- Speed box -->
          <div class="rounded-xl border border-slate-600 bg-slate-900/40 p-4">
            <h3 class="text-2xl font-bold">{{ t('metric.speed') }}</h3>
            <dl class="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 text-xl">
              <dt class="text-slate-300">{{ t('metric.today') }}</dt>
              <dd class="text-5xl font-bold tabular-nums">{{ formatValue(press.judgment.speed.today) }}</dd>
              <dt class="text-slate-300">{{ t('metric.average') }}</dt>
              <dd class="font-semibold tabular-nums">{{ formatValue(press.judgment.speed.average) }}</dd>
              <dt class="text-slate-300">{{ t('metric.diff') }}</dt>
              <dd class="font-semibold tabular-nums">{{ formatDiff(press.judgment.speed.diffPercent) }}</dd>
              <dt class="text-slate-300">{{ t('compare.result') }}</dt>
              <dd>
                <JudgmentBadge :style="judgmentStyle(press.judgment.speed.judgment)" class="!text-xl" />
              </dd>
            </dl>
            <p class="mt-4 rounded-lg bg-slate-800 p-3 text-3xl font-bold leading-tight" data-testid="speed-comment">
              {{ press.comments.speed ?? t('card.noComment') }}
            </p>
          </div>

          <!-- Loss rate box -->
          <div class="rounded-xl border border-slate-600 bg-slate-900/40 p-4">
            <h3 class="text-2xl font-bold">{{ t('metric.loss') }}</h3>
            <dl class="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 text-xl">
              <dt class="text-slate-300">{{ t('metric.today') }}</dt>
              <dd class="text-5xl font-bold tabular-nums">{{ formatValue(press.judgment.loss.today) }}%</dd>
              <dt class="text-slate-300">{{ t('metric.average') }}</dt>
              <dd class="font-semibold tabular-nums">{{ formatValue(press.judgment.loss.average) }}%</dd>
              <dt class="text-slate-300">{{ t('metric.diff') }}</dt>
              <dd class="font-semibold tabular-nums">{{ formatDiff(press.judgment.loss.diffPercent) }}</dd>
              <dt class="text-slate-300">{{ t('compare.result') }}</dt>
              <dd>
                <JudgmentBadge :style="judgmentStyle(press.judgment.loss.judgment)" class="!text-xl" />
              </dd>
            </dl>
            <p class="mt-4 rounded-lg bg-slate-800 p-3 text-3xl font-bold leading-tight" data-testid="loss-comment">
              {{ press.comments.loss ?? t('card.noComment') }}
            </p>
          </div>
        </div>
      </div>
    </div>
    <p v-else class="mt-4 text-2xl text-slate-300" data-testid="comparison-empty">{{ t('compare.noComplete') }}</p>
  </section>
</template>
