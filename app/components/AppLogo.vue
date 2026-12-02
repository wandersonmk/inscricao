<script setup lang="ts">
import { APP } from '~/constants/app'

// Logotipo da Academy (public/marca). Letras escuras: só em fundo claro.
// A altura vem de fora, pela classe (ex.: class="h-10").
</script>

<template>
  <picture>
    <source srcset="/marca/logo.webp" type="image/webp">
    <img
      src="/marca/logo.png"
      :alt="APP.nome"
      width="720"
      height="252"
      fetchpriority="high"
      decoding="async"
      class="h-full w-auto select-none"
      draggable="false"
    >
  </picture>
</template>
