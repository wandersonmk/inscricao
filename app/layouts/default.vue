<template>
  <div class="fonte-site relative flex min-h-screen flex-col overflow-x-clip bg-white font-marca text-slate-900">
    <!-- Fundo: grade fina que some para baixo e luz violeta no alto -->
    <div class="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[760px]" aria-hidden="true">
      <div class="grade absolute inset-0" />
      <div class="absolute inset-x-0 top-0 h-[560px] bg-[radial-gradient(60%_60%_at_50%_0%,theme(colors.violet.100/70%),transparent)]" />
    </div>

    <AppHeader />

    <main class="relative flex-1">
      <slot />
    </main>

    <AppFooter class="relative" />

    <AppVoltarTopo />
    <ClientOnly>
      <AssistenteSite />
    </ClientOnly>
  </div>
</template>

<style scoped>
/* Inter com os números e letras alternativos que deixam a leitura mais limpa. */
.fonte-site {
  font-feature-settings: 'cv02', 'cv03', 'cv04', 'cv11';
}
.grade {
  background-image:
    linear-gradient(to right, rgb(15 23 42 / 0.045) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(15 23 42 / 0.045) 1px, transparent 1px);
  background-size: 56px 56px;
  background-position: center top;
  mask-image: radial-gradient(ellipse 70% 65% at 50% 0%, black 30%, transparent 100%);
}
</style>
