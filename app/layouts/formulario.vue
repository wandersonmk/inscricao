<script setup lang="ts">
import { APP } from '~/constants/app'

// Layout dos formulários de link curto (/f/<codigo>): só o logo pequeno no
// alto e o conteúdo. Sem o cabeçalho, o rodapé e o assistente do site, para
// a pessoa focar em responder.
</script>

<template>
  <div class="fonte-site relative flex min-h-screen flex-col overflow-x-clip bg-slate-50 font-marca text-slate-900">
    <!-- Luz suave no alto (só enfeite) -->
    <div class="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(60%_70%_at_50%_0%,theme(colors.violet.100/80%),transparent)]" aria-hidden="true" />

    <header class="relative flex justify-center px-4 pb-2 pt-6 sm:pt-8">
      <img
        src="/marca/logo-login.webp"
        :alt="APP.nome"
        width="400"
        height="170"
        decoding="async"
        draggable="false"
        class="block h-10 w-auto select-none sm:h-11"
      >
    </header>

    <main class="relative flex-1 px-4 pb-10 pt-4 sm:pb-16">
      <slot />
    </main>

    <p class="relative px-4 pb-6 text-center text-xs text-slate-500">
      {{ APP.nome }} · {{ APP.local.cidade }}
    </p>
  </div>
</template>

<style scoped>
/* Inter com as letras alternativas do site (mesmo ajuste do layout padrão). */
.fonte-site {
  font-feature-settings: 'cv02', 'cv03', 'cv04', 'cv11';
}
</style>
