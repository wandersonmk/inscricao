<script setup lang="ts">
import { APP } from '~/constants/app'
</script>

<template>
  <header class="sticky top-0 z-30 border-b border-border/60 bg-background/80 backdrop-blur">
    <div class="mx-auto flex h-16 w-full max-w-6xl items-center px-4 sm:px-6">
      <NuxtLink to="/" class="flex items-center gap-2.5 text-foreground">
        <span class="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
          <i class="fa-solid fa-graduation-cap" aria-hidden="true" />
        </span>
        <span class="text-base font-medium">{{ APP.nome }}</span>
      </NuxtLink>
    </div>
  </header>
</template>
