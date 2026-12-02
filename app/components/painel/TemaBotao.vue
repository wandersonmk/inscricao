<script setup lang="ts">
const { tema, alternar } = useTemaPainel()

const rotulo = computed(() => (tema.value === 'escuro' ? 'Mudar para tema claro' : 'Mudar para tema escuro'))
</script>

<template>
  <button
    type="button"
    class="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    :title="rotulo"
    :aria-label="rotulo"
    @click="alternar"
  >
    <Transition name="tema-icone" mode="out-in">
      <i v-if="tema === 'escuro'" key="sol" class="fa-solid fa-sun text-sm" aria-hidden="true" />
      <i v-else key="lua" class="fa-solid fa-moon text-sm" aria-hidden="true" />
    </Transition>
  </button>
</template>

<style scoped>
.tema-icone-enter-active,
.tema-icone-leave-active {
  transition: transform 0.2s ease, opacity 0.2s ease;
}
.tema-icone-enter-from {
  opacity: 0;
  transform: rotate(-90deg) scale(0.6);
}
.tema-icone-leave-to {
  opacity: 0;
  transform: rotate(90deg) scale(0.6);
}
@media (prefers-reduced-motion: reduce) {
  .tema-icone-enter-active,
  .tema-icone-leave-active {
    transition: none;
  }
}
</style>
