<script setup lang="ts">
import type { JudgmentStyle } from '../logic/judgmentStyle'

defineProps<{ style: JudgmentStyle }>()
</script>

<template>
  <span
    class="inline-block whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold"
    :class="style.badgeClass"
  >
    {{ style.label }}
  </span>
</template>
