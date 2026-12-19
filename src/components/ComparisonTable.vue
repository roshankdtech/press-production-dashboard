<script setup lang="ts">
import { t } from '../logic/i18n'
import type { DashboardView, PressView } from '../logic/dashboard'
import { formatDiff, formatValue } from '../logic/format'
import { judgmentStyle, overallStyle } from '../logic/judgmentStyle'
import JudgmentBadge from './JudgmentBadge.vue'

defineProps<{ view: DashboardView }>()

/** Each press gets its own card: name, speed and loss against this month's average, comments, and time. */
function cardClass(press: PressView): string {
  return overallStyle(press.judgment.overall).cardClass
}
</script>

<template>
  <section class="space-y-4" :aria-label="t('compare.aria')">
    <p class="text-xl text-slate-400">{{ view.date }} · {{ t('summary.updated', { time: view.updatedAt }) }}</p>

    <article
      v-for="press in view.presses"
      :key="press.judgment.press"
      class="rounded-xl border-2 p-4 shadow-sm"
      :class="cardClass(press)"
      :aria-label="t('card.production', { press: press.judgment.press })"
      data-testid="press-card"
    >
      <header class="flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-4xl font-bold">{{ press.judgment.press }}</h2>
        <JudgmentBadge :style="overallStyle(press.judgment.overall)" class="!text-xl" />
      </header>

      <p v-if="!press.judgment.hasTodayData" class="mt-6 text-2xl font-semibold text-slate-300" data-testid="press-waiting">
        {{ t('main.waiting') }}
      </p>

      <template v-else>
        <p v-if="press.judgment.cautious" class="mt-2 text-lg text-slate-300">{{ t('card.cautious') }}</p>

        <div class="mt-4 grid gap-4 md:grid-cols-2">
          <!-- Speed -->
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

          <!-- Loss rate -->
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
      </template>

      <footer class="mt-4 text-sm text-slate-400">{{ t('card.updated', { time: view.updatedAt }) }}</footer>
    </article>

    <p v-if="view.presses.length === 0" class="text-2xl text-slate-300" data-testid="comparison-empty">{{ t('compare.noComplete') }}</p>
  </section>
</template>
