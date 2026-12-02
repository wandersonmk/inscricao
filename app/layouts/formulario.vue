<script setup lang="ts">
// Layout dos formulários de link curto (/f/<codigo>): sem o cabeçalho, o
// rodapé e o assistente do site, para a pessoa focar em responder. O fundo,
// o logo e o cartão ficam na própria página (<FormularioPalco>), na cor do
// formulário.
</script>

<template>
  <div class="fonte-site min-h-dvh overflow-x-clip bg-white font-marca text-slate-900 antialiased">
    <slot />
  </div>
</template>

<style scoped>
/* Inter com as letras alternativas do site (mesmo ajuste do layout padrão). */
.fonte-site {
  font-feature-settings: 'cv02', 'cv03', 'cv04', 'cv11';
}
</style>
