<script setup lang="ts">
import { useVitrineAoVivo } from '~/composables/useVitrineAoVivo'

// Cursos e palestras mudam na tela na hora em que a equipe altera no painel.
useVitrineAoVivo()
</script>

<template>
  <div class="fonte-site relative flex min-h-screen flex-col overflow-x-clip bg-white font-marca text-slate-900">
    <!-- Fundo: degradê de cores que passa devagar no alto da página (manchas
         de luz violeta, fúcsia, azul e índigo), grade fina por cima e tudo
         sumindo para o branco lá embaixo. Só transform: leve no celular. -->
    <div class="fundo pointer-events-none absolute inset-x-0 top-0 h-[880px] overflow-hidden" aria-hidden="true">
      <div class="mancha mancha-1" />
      <div class="mancha mancha-2" />
      <div class="mancha mancha-3" />
      <div class="mancha mancha-4" />
      <div class="grade absolute inset-0" />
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

/* Tudo some para o branco de cima para baixo. */
.fundo {
  mask-image: linear-gradient(to bottom, black 0%, black 45%, transparent 100%);
}

/* Manchas de luz: degradês radiais (já são suaves, sem blur pesado). */
.mancha {
  position: absolute;
  border-radius: 9999px;
  opacity: 0.55;
  will-change: transform;
}
.mancha-1 {
  top: -260px;
  left: -10%;
  width: 760px;
  height: 640px;
  background: radial-gradient(closest-side, rgb(167 139 250 / 0.75), rgb(167 139 250 / 0) 100%);
}
.mancha-2 {
  top: -220px;
  right: -12%;
  width: 720px;
  height: 620px;
  background: radial-gradient(closest-side, rgb(240 171 252 / 0.7), rgb(240 171 252 / 0) 100%);
}
.mancha-3 {
  top: 120px;
  left: 30%;
  width: 680px;
  height: 520px;
  background: radial-gradient(closest-side, rgb(125 211 252 / 0.45), rgb(125 211 252 / 0) 100%);
}
.mancha-4 {
  top: 40px;
  left: 55%;
  width: 560px;
  height: 480px;
  background: radial-gradient(closest-side, rgb(129 140 248 / 0.45), rgb(129 140 248 / 0) 100%);
}

/* Celular: manchas menores, para a cor caber na tela. */
@media (max-width: 640px) {
  .mancha-1 { width: 480px; height: 420px; top: -200px; left: -40%; }
  .mancha-2 { width: 460px; height: 400px; top: -160px; right: -45%; }
  .mancha-3 { width: 420px; height: 360px; top: 160px; left: 5%; }
  .mancha-4 { width: 380px; height: 320px; top: 60px; left: 35%; }
}

@media (prefers-reduced-motion: no-preference) {
  .mancha-1 { animation: flutuar-1 22s ease-in-out infinite alternate; }
  .mancha-2 { animation: flutuar-2 26s ease-in-out infinite alternate; }
  .mancha-3 { animation: flutuar-3 30s ease-in-out infinite alternate; }
  .mancha-4 { animation: flutuar-4 24s ease-in-out infinite alternate; }
}
@keyframes flutuar-1 {
  from { transform: translate3d(0, 0, 0) scale(1); }
  to { transform: translate3d(18%, 10%, 0) scale(1.12); }
}
@keyframes flutuar-2 {
  from { transform: translate3d(0, 0, 0) scale(1.05); }
  to { transform: translate3d(-20%, 14%, 0) scale(0.95); }
}
@keyframes flutuar-3 {
  from { transform: translate3d(-10%, 0, 0) scale(0.95); }
  to { transform: translate3d(14%, -12%, 0) scale(1.1); }
}
@keyframes flutuar-4 {
  from { transform: translate3d(0, 0, 0) scale(1); }
  to { transform: translate3d(-22%, 8%, 0) scale(1.15); }
}

/* Grade fina por cima da cor, mais forte no centro do alto. */
.grade {
  background-image:
    linear-gradient(to right, rgb(15 23 42 / 0.05) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(15 23 42 / 0.05) 1px, transparent 1px);
  background-size: 56px 56px;
  background-position: center top;
  mask-image: radial-gradient(ellipse 70% 60% at 50% 0%, black 25%, transparent 100%);
}
</style>
