<template>
  <!-- Fundo das páginas de matrícula e pré-matrícula (<InscricaoFundo />, dentro
       de um bloco "relative isolate"): luzes de cor (violeta, fúcsia e azul)
       que passam devagar atrás dos cartões e um tom lilás que sobe do pé da
       página. Soma com o degradê do alto, que vem do layout. Só transform. -->
  <div class="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
    <div class="base absolute inset-0" />
    <div class="luz luz-1" />
    <div class="luz luz-2" />
    <div class="luz luz-3" />
  </div>
</template>

<style scoped>
.base {
  background: linear-gradient(to bottom, rgb(245 243 255 / 0) 0%, rgb(245 243 255 / 0.6) 45%, rgb(237 233 254 / 0.7) 100%);
}

.luz {
  position: absolute;
  border-radius: 9999px;
  will-change: transform;
}
/* Atrás do formulário, à esquerda */
.luz-1 {
  top: 14%;
  left: -14%;
  width: 760px;
  height: 640px;
  background: radial-gradient(closest-side, rgb(167 139 250 / 0.38), rgb(167 139 250 / 0) 100%);
}
/* Atrás do resumo, à direita */
.luz-2 {
  top: 4%;
  right: -12%;
  width: 660px;
  height: 580px;
  background: radial-gradient(closest-side, rgb(240 171 252 / 0.34), rgb(240 171 252 / 0) 100%);
}
/* Pé da página, no meio */
.luz-3 {
  bottom: -20%;
  left: 28%;
  width: 780px;
  height: 560px;
  background: radial-gradient(closest-side, rgb(125 211 252 / 0.26), rgb(125 211 252 / 0) 100%);
}

/* Celular: luzes menores, para a cor caber na tela. */
@media (max-width: 640px) {
  .luz-1 { width: 460px; height: 420px; top: 20%; left: -45%; }
  .luz-2 { width: 420px; height: 380px; top: 2%; right: -50%; }
  .luz-3 { width: 480px; height: 380px; bottom: -10%; left: 0; }
}

@media (prefers-reduced-motion: no-preference) {
  .luz-1 { animation: passar-1 26s ease-in-out infinite alternate; }
  .luz-2 { animation: passar-2 30s ease-in-out infinite alternate; }
  .luz-3 { animation: passar-3 34s ease-in-out infinite alternate; }
}
@keyframes passar-1 {
  from { transform: translate3d(0, 0, 0) scale(1); }
  to { transform: translate3d(16%, -8%, 0) scale(1.1); }
}
@keyframes passar-2 {
  from { transform: translate3d(0, 0, 0) scale(1.05); }
  to { transform: translate3d(-18%, 12%, 0) scale(0.95); }
}
@keyframes passar-3 {
  from { transform: translate3d(-8%, 0, 0) scale(0.95); }
  to { transform: translate3d(12%, -10%, 0) scale(1.08); }
}
</style>
