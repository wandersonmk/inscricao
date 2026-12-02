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
  <section class="cartao-painel flex min-w-0 flex-col p-4 sm:p-5">
    <header class="mb-4 flex items-start justify-between gap-3">
      <div class="flex min-w-0 items-start gap-3">
        <span
          v-if="icone"
          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-violet-600 ring-1 ring-inset ring-violet-500/15 dark:from-violet-500/25 dark:to-fuchsia-500/20 dark:text-violet-200 dark:ring-violet-400/20"
        >
          <i :class="icone" class="text-[13px]" aria-hidden="true" />
        </span>
        <div class="min-w-0">
          <h2 class="truncate text-[15px] font-medium leading-snug">{{ titulo }}</h2>
          <p v-if="subtitulo" class="mt-0.5 text-xs text-muted-foreground">{{ subtitulo }}</p>
        </div>
      </div>
      <NuxtLink
        v-if="link && linkTexto"
        :to="link"
        class="group/link inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-violet-700 transition-colors hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300 dark:hover:bg-violet-500/10"
      >
        {{ linkTexto }}
        <i class="fa-solid fa-arrow-right text-[10px] transition-transform motion-safe:group-hover/link:translate-x-0.5" aria-hidden="true" />
      </NuxtLink>
    </header>
    <div class="flex min-h-0 flex-1 flex-col">
      <slot />
    </div>
  </section>
</template>
