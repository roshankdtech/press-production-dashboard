<script setup lang="ts">
import { t } from '../logic/i18n'
import { computed } from 'vue'
import type { PressView } from '../logic/dashboard'
import { overallStyle } from '../logic/judgmentStyle'
import JudgmentBadge from './JudgmentBadge.vue'
import MetricRow from './MetricRow.vue'

const props = defineProps<{
  view: PressView
  /** WP6.3: large comment text when true. */
  largeText: boolean
}>()

const cardStyle = computed(() => overallStyle(props.view.judgment.overall))
const hasToday = computed(() => props.view.judgment.hasTodayData)
</script>

<template>
  <article
    class="flex flex-col rounded-xl border-2 p-4 shadow-sm"
    :class="cardStyle.cardClass"
    :aria-label="t('card.production', { press: view.judgment.press })"
  >
    <header class="flex items-center justify-between gap-2">
      <h2 class="text-xl font-bold">{{ view.judgment.press }}</h2>
      <JudgmentBadge :style="cardStyle" />
    </header>

    <p v-if="!hasToday" class="mt-6 text-lg text-slate-700">{{ t('main.waiting') }}</p>

    <template v-else>
      <div class="mt-4 grid gap-3">
        <MetricRow :title="t('metric.speed')" :result="view.judgment.speed" />
        <MetricRow :title="t('metric.loss')" :result="view.judgment.loss" unit="%" />
      </div>

      <p
        class="mt-4 font-semibold leading-snug"
        :class="largeText ? 'text-2xl' : 'text-base'"
        data-testid="main-comment"
      >
        {{ view.mainComment ?? t('card.noComment') }}
      </p>

      <p v-if="view.judgment.cautious" class="mt-2 text-sm text-slate-700">
        {{ t('card.cautious') }}
      </p>
    </template>

    <footer class="mt-auto pt-4 text-xs text-slate-600">{{ t('card.updated', { time: view.updatedAt }) }}</footer>
  </article>
</template>
