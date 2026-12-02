<script setup lang="ts">
// Título de uma seção de formulário do painel (<PainelSecaoTitulo icone titulo texto />).
const props = defineProps<{
  /** Ícone do Font Awesome (fa-solid), ex.: "fa-wallet". */
  icone: string
  titulo: string
  texto?: string
}>()
</script>

<template>
  <header class="flex items-start gap-3">
    <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-300" aria-hidden="true">
      <i class="fa-solid text-[13px]" :class="props.icone" />
    </span>
    <div class="min-w-0">
      <h3 class="text-sm font-medium leading-tight">{{ props.titulo }}</h3>
      <p v-if="props.texto" class="mt-0.5 text-xs text-muted-foreground">{{ props.texto }}</p>
    </div>
  </header>
</template>
