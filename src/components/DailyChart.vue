<script lang="ts">
/** Data for one daily production chart, built by ComparisonTable. */
export interface ChartData {
  width: number
  height: number
  left: number
  right: number
  top: number
  bottom: number
  ticks: { y: number; label: string }[]
  baseY: number
  bars: { x: number; y: number; w: number; h: number; label: string; day: number; dayX: number }[]
  hasBudget: boolean
  budgetY: number
  hasAvg: boolean
  avgY: number
}
</script>

<script setup lang="ts">
import { t } from '../logic/i18n'

defineProps<{ chart: ChartData }>()
</script>

<template>
    <svg
      v-if="chart.bars.length > 0"
      class="w-full"
        :viewBox="`0 0 ${chart.width} ${chart.height}`"
        role="img"
      >
        <!-- Gridlines and y-axis values -->
        <g v-for="(tick, i) in chart.ticks" :key="'t' + i">
          <line :x1="chart.left" :x2="chart.width - chart.right" :y1="tick.y" :y2="tick.y" stroke="#334155" />
          <text :x="chart.left - 6" :y="tick.y + 3" text-anchor="end" font-size="16" fill="#94a3b8">{{ tick.label }}</text>
        </g>
        <text
          :x="12"
          :y="chart.top + (chart.height - chart.top - chart.bottom) / 2"
          text-anchor="middle"
          font-size="16"
          fill="#94a3b8"
          :transform="`rotate(-90 12 ${chart.top + (chart.height - chart.top - chart.bottom) / 2})`"
        >{{ t('dash.yAxis') }}</text>

        <!-- Bars with value labels -->
        <rect
          v-for="(bar, i) in chart.bars"
          :key="'b' + i"
          :x="bar.x"
          :y="bar.y"
          :width="bar.w"
          :height="bar.h"
          rx="2"
          fill="#3b82f6"
        />
        <text
          v-for="(bar, i) in chart.bars"
          :key="'v' + i"
          :x="bar.x + bar.w / 2"
          :y="bar.y + 12"
          text-anchor="middle"
          font-size="15"
          font-weight="700"
          fill="#ffffff"
        >{{ bar.label }}</text>

        <!-- Day numbers and x-axis title -->
        <line :x1="chart.left" :x2="chart.width - chart.right" :y1="chart.baseY" :y2="chart.baseY" stroke="#64748b" />
        <text
          v-for="(bar, i) in chart.bars"
          :key="'d' + i"
          :x="bar.dayX"
          :y="chart.baseY + 14"
          text-anchor="middle"
          font-size="16"
          fill="#94a3b8"
        >{{ bar.day }}</text>
        <text
          :x="(chart.left + chart.width - chart.right) / 2"
          :y="chart.height - 6"
          text-anchor="middle"
          font-size="16"
          fill="#94a3b8"
        >{{ t('dash.dayAxis') }}</text>

        <!-- Budget (dashed) and monthly average (solid) -->
        <line
          v-if="chart.hasBudget"
          :x1="chart.left"
          :x2="chart.width - chart.right"
          :y1="chart.budgetY"
          :y2="chart.budgetY"
          stroke="#cbd5e1"
          stroke-dasharray="5 4"
        />
        <line
          v-if="chart.hasAvg"
          :x1="chart.left"
          :x2="chart.width - chart.right"
          :y1="chart.avgY"
          :y2="chart.avgY"
          stroke="#f97316"
          stroke-width="3"
        />
      </svg>
</template>
