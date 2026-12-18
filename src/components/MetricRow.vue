<script setup lang="ts">
import { t } from '../logic/i18n'
import { computed } from 'vue'
import type { MetricResult } from '../logic/judgment'
import { formatDiff, formatValue } from '../logic/format'
import { judgmentStyle } from '../logic/judgmentStyle'
import JudgmentBadge from './JudgmentBadge.vue'

const props = defineProps<{
  title: string
  result: MetricResult
  /** Unit shown after the values, for example "%" for loss. */
  unit?: string
}>()

const style = computed(() => judgmentStyle(props.result.judgment))
</script>

<template>
  <div class="rounded-lg bg-white/70 p-3 text-slate-900 ring-1 ring-slate-300">
    <div class="flex items-center justify-between gap-2">
      <span class="text-sm font-medium text-slate-700">{{ title }}</span>
      <JudgmentBadge :style="style" />
    </div>
    <dl class="mt-2 grid grid-cols-3 gap-2 text-sm">
      <div>
        <dt class="text-slate-600">{{ t('metric.today') }}</dt>
        <dd class="text-lg font-bold tabular-nums">
          {{ formatValue(result.today) }}<span class="text-xs font-normal">{{ unit }}</span>
        </dd>
      </div>
      <div>
        <dt class="text-slate-600">{{ t('metric.average') }}</dt>
        <dd class="font-semibold tabular-nums">
          {{ formatValue(result.average) }}<span class="text-xs font-normal">{{ unit }}</span>
        </dd>
      </div>
      <div>
        <dt class="text-slate-600">{{ t('metric.diff') }}</dt>
        <dd class="font-semibold tabular-nums">{{ formatDiff(result.diffPercent) }}</dd>
      </div>
    </dl>
  </div>
</template>
