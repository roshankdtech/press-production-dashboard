<script setup lang="ts">
import { t } from '../logic/i18n'
import { computed } from 'vue'
import type { DashboardView } from '../logic/dashboard'

const props = defineProps<{ view: DashboardView }>()

const items = computed(() => [
  { label: t('summary.good'), value: props.view.summary.good, cls: 'text-blue-700' },
  { label: t('summary.onPar'), value: props.view.summary.onPar, cls: 'text-gray-700' },
  { label: t('summary.attention'), value: props.view.summary.attention, cls: 'text-yellow-800' },
  { label: t('summary.underReview'), value: props.view.summary.underReview, cls: 'text-gray-600' },
])
</script>

<template>
  <section class="rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-200" :aria-label="t('summary.aria')">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 class="text-lg font-bold">{{ t('summary.title') }}</h2>
      <p class="text-sm text-gray-500">{{ view.date }} · {{ t('summary.updated', { time: view.updatedAt }) }}</p>
    </div>

    <ul class="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
      <li v-for="item in items" :key="item.label" class="rounded-lg bg-gray-50 p-3">
        <p class="text-sm text-gray-600">{{ item.label }}</p>
        <p class="text-2xl font-bold tabular-nums" :class="item.cls">{{ item.value }}</p>
      </li>
    </ul>
  </section>
</template>
