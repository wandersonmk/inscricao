<script setup lang="ts">
// Fundo da página do formulário (só enfeite): degradê claro na cor do
// formulário, luzes desfocadas que flutuam devagar e uma grade fina que some.
// Fica dentro de <FormularioMoldura>. Com "reduzir movimento", fica parado.
withDefaults(defineProps<{
  /** Preso à caixa (prévia do painel) em vez da tela inteira. */
  contido?: boolean
}>(), { contido: false })
</script>

<template>
  <div class="pointer-events-none inset-0 -z-10 overflow-hidden" :class="contido ? 'absolute' : 'fixed'" aria-hidden="true">
    <!-- Do tom claro da 1ª cor (alto) ao da 2ª (pé); sem 2ª cor, os dois são iguais. -->
    <div class="absolute inset-0 bg-[linear-gradient(165deg,var(--cor-clara)_0%,#ffffff_48%,var(--cor-2-clara)_100%)]" />
    <div class="luz luz-1 bg-[color:var(--cor)]" />
    <div class="luz luz-2 bg-[color:var(--cor-2)]" />
    <div class="luz luz-3 bg-[color:var(--cor-2)]" />
    <div class="grade absolute inset-0" />
    <div class="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-white/70 to-transparent" />
  </div>
</template>

<style scoped>
.luz {
  position: absolute;
  border-radius: 9999px;
  filter: blur(72px);
  will-change: transform;
}
.luz-1 {
  top: -14rem;
  left: -10rem;
  width: 34rem;
  height: 34rem;
  opacity: 0.32;
}
.luz-2 {
  top: 18%;
  right: -12rem;
  width: 30rem;
  height: 30rem;
  opacity: 0.26;
}
.luz-3 {
  bottom: -16rem;
  left: 22%;
  width: 36rem;
  height: 28rem;
  opacity: 0.18;
}
.grade {
  background-image:
    linear-gradient(to right, rgb(15 23 42 / 0.04) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(15 23 42 / 0.04) 1px, transparent 1px);
  background-size: 48px 48px;
  mask-image: radial-gradient(ellipse 70% 60% at 50% 0%, black 20%, transparent 100%);
}

@media (prefers-reduced-motion: no-preference) {
  .luz-1 {
    animation: flutuar-1 22s ease-in-out infinite alternate;
  }
  .luz-2 {
    animation: flutuar-2 26s ease-in-out infinite alternate;
  }
  .luz-3 {
    animation: flutuar-3 30s ease-in-out infinite alternate;
  }
}
@keyframes flutuar-1 {
  to {
    transform: translate(6rem, 4rem) scale(1.12);
  }
}
@keyframes flutuar-2 {
  to {
    transform: translate(-5rem, 6rem) scale(0.9);
  }
}
@keyframes flutuar-3 {
  to {
    transform: translate(4rem, -5rem) scale(1.15);
  }
}
</style>
