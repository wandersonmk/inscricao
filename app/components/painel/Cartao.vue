<script setup lang="ts">
/** Moldura das seções do dashboard: título com ícone e link "ver tudo". */
defineProps<{
  titulo: string
  subtitulo?: string
  icone?: string
  link?: string
  linkTexto?: string
}>()
</script>

<template>
  <section class="flex min-w-0 flex-col rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
    <header class="mb-4 flex items-start justify-between gap-3">
      <div class="flex min-w-0 items-start gap-2.5">
        <span v-if="icone" class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300">
          <i :class="icone" class="text-[13px]" aria-hidden="true" />
        </span>
        <div class="min-w-0">
          <h2 class="truncate text-[15px] font-medium">{{ titulo }}</h2>
          <p v-if="subtitulo" class="mt-0.5 text-xs text-muted-foreground">{{ subtitulo }}</p>
        </div>
      </div>
      <NuxtLink
        v-if="link && linkTexto"
        :to="link"
        class="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-violet-700 hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300 dark:hover:bg-violet-500/10"
      >
        {{ linkTexto }}
        <i class="fa-solid fa-arrow-right text-[10px]" aria-hidden="true" />
      </NuxtLink>
    </header>
    <div class="flex min-h-0 flex-1 flex-col">
      <slot />
    </div>
  </section>
</template>
