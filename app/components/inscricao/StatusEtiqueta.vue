<script setup lang="ts">
import { STATUS } from '~/constants/app'

const props = defineProps<{ status: StatusInscricao }>()
</script>

<template>
  <span
    class="inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs"
    :class="STATUS[props.status].classe"
  >
    {{ STATUS[props.status].rotulo }}
  </span>
</template>
