<script setup lang="ts">
// Barra de carregamento da IA com porcentagem (<PainelProgressoIA :porcentagem />).
// O texto acompanha a barra (o que a IA está fazendo); em 100%, "Pronto!".
// Use com useProgressoIA().
const props = withDefaults(defineProps<{
  porcentagem: number
  /** Frases por faixa da barra, do começo ao fim (a última vale até 99%). */
  frases?: string[]
}>(), {
  frases: () => ['Lendo o seu pedido', 'Escolhendo as perguntas', 'Montando as opções de resposta', 'Ajustando textos e cores', 'Revisando tudo']
})

const pronto = computed(() => props.porcentagem >= 100)
const frase = computed(() => {
  if (pronto.value) return 'Pronto!'
  const n = props.frases.length
  const i = Math.min(n - 1, Math.floor((props.porcentagem / 92) * n))
  return props.frases[i] ?? ''
})
</script>

<template>
  <div class="rounded-xl border border-violet-500/25 bg-gradient-to-br from-violet-500/[0.08] to-fuchsia-500/[0.06] px-4 py-3.5">
    <div class="flex items-center justify-between gap-3 text-sm">
      <span class="flex min-w-0 items-center gap-2 text-violet-900 dark:text-violet-100">
        <i
          class="fa-solid text-[13px]"
          :class="pronto ? 'fa-circle-check text-emerald-600 dark:text-emerald-400' : 'fa-wand-magic-sparkles motion-safe:animate-pulse'"
          aria-hidden="true"
        />
        <span class="truncate">{{ frase }}{{ pronto ? '' : '...' }}</span>
      </span>
      <span class="shrink-0 text-base font-medium tabular-nums text-violet-700 dark:text-violet-300">{{ porcentagem }}%</span>
    </div>
    <div
      class="mt-2.5 h-2.5 overflow-hidden rounded-full bg-violet-500/15"
      role="progressbar"
      aria-label="Progresso da IA"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="porcentagem"
    >
      <div
        class="barra relative h-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500"
        :class="pronto ? 'duration-200' : 'duration-500'"
        :style="{ width: `${porcentagem}%` }"
      />
    </div>
    <!-- Leitor de tela: só as trocas de frase, não cada número. -->
    <p class="sr-only" aria-live="polite">{{ frase }}</p>
  </div>
</template>

<style scoped>
.barra {
  transition-property: width;
  transition-timing-function: ease-out;
}
/* Brilho que passa pela barra enquanto a IA trabalha. */
.barra::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg, transparent 20%, rgb(255 255 255 / 0.45) 50%, transparent 80%);
  transform: translateX(-100%);
}
@media (prefers-reduced-motion: no-preference) {
  .barra::after {
    animation: brilhar 1.4s ease-in-out infinite;
  }
}
@keyframes brilhar {
  to {
    transform: translateX(100%);
  }
}
</style>
