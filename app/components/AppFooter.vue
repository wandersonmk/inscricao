<script setup lang="ts">
import { APP } from '~/constants/app'

const ano = new Date().getFullYear()
</script>

<template>
  <footer class="border-t border-border/60">
    <div class="mx-auto flex h-14 w-full max-w-6xl items-center justify-center px-4 text-xs text-muted-foreground sm:px-6">
      © {{ ano }} {{ APP.nome }}. Todos os direitos reservados.
    </div>
  </footer>
</template>
