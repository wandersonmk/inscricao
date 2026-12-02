<script setup lang="ts">
// Liga/desliga (role="switch"). Clique ou espaço muda o valor.
const ligado = defineModel<boolean>({ default: false })
withDefaults(defineProps<{
  rotulo: string
  /** Esconde o rótulo (fica só para leitores de tela). */
  semRotulo?: boolean
  disabled?: boolean
}>(), { semRotulo: false, disabled: false })
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="ligado"
    :disabled="disabled"
    class="group inline-flex shrink-0 items-center gap-2.5 rounded-full text-sm focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
    @click="ligado = !ligado"
  >
    <span
      class="relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 group-focus-visible:ring-2 group-focus-visible:ring-violet-500 group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-background"
      :class="ligado ? 'bg-violet-600' : 'bg-muted-foreground/30'"
    >
      <span
        class="inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 motion-reduce:transition-none"
        :class="ligado ? 'translate-x-[22px]' : 'translate-x-0.5'"
      />
    </span>
    <span :class="semRotulo ? 'sr-only' : ''">{{ rotulo }}</span>
  </button>
</template>
