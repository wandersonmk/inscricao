<script setup lang="ts">
import { NuxtLink } from '#components'

const props = withDefaults(defineProps<{
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive'
  size?: 'sm' | 'md' | 'lg'
  block?: boolean
  loading?: boolean
  disabled?: boolean
  type?: 'button' | 'submit' | 'reset'
  /** Com `to`, vira um link (NuxtLink) com a mesma aparência. */
  to?: string
}>(), {
  variant: 'primary',
  size: 'md',
  block: false,
  loading: false,
  disabled: false,
  type: 'button',
  to: undefined
})

const componente = computed(() => (props.to ? NuxtLink : 'button'))

const classesVariante = computed(() => ({
  primary: 'bg-primary text-primary-foreground hover:bg-primary/90',
  secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
  outline: 'border border-border bg-transparent text-foreground hover:bg-muted',
  ghost: 'bg-transparent text-foreground hover:bg-muted',
  destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
}[props.variant]))

const classesTamanho = computed(() => ({
  sm: 'h-9 px-3 text-sm',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-6 text-base'
}[props.size]))
</script>

<template>
  <component
    :is="componente"
    :to="props.to"
    :type="props.to ? undefined : props.type"
    :disabled="props.to ? undefined : (props.disabled || props.loading)"
    :aria-busy="props.loading || undefined"
    class="inline-flex items-center justify-center gap-2 rounded-lg font-normal transition-[color,background-color,border-color,transform] duration-150 ease-out motion-safe:active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
    :class="[classesVariante, classesTamanho, { 'w-full': props.block, 'cursor-wait': props.loading }]"
  >
    <span
      v-if="props.loading"
      class="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
      aria-hidden="true"
    />
    <slot />
  </component>
</template>
