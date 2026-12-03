<script setup lang="ts">
/**
 * Cartão de número do dashboard, no estilo limpo: fundo do cartão, cor só no
 * ícone e num toque leve de fundo (uma cor por cartão), rótulo, número grande,
 * variação contra o período anterior e uma linha de apoio. Com `to` vira link;
 * com `botao` vira botão (evento "abrir", ex.: abrir uma lista num modal).
 * Com erro mostra "—" e "Tentar de novo", nunca 0.
 */
export type TomKpi = 'violeta' | 'azul' | 'rosa' | 'indigo' | 'ambar' | 'esmeralda'

const props = withDefaults(defineProps<{
  rotulo: string
  icone: string
  valor: string
  detalhe?: string | null
  /** Para a variação: números do período atual e do anterior. */
  atual?: number | null
  anterior?: number | null
  comparacao?: string
  /** Subir é ruim (ex.: "não se inscreveram"): inverte as cores da variação. */
  inverter?: boolean
  carregando?: boolean
  erro?: boolean
  to?: string | null
  /** Clicável sem sair da página: emite "abrir". */
  botao?: boolean
  dica?: string | null
  tom?: TomKpi
}>(), {
  detalhe: null,
  atual: null,
  anterior: null,
  comparacao: undefined,
  to: null,
  dica: null,
  tom: 'violeta'
})
const emit = defineEmits<{ (e: 'tentar-de-novo'): void, (e: 'abrir'): void }>()

// Cor só no ícone, num degradê bem leve no canto e na borda ao passar o mouse.
const TONS: Record<TomKpi, { icone: string, tinta: string, borda: string }> = {
  violeta: { icone: 'bg-violet-500/10 text-violet-600 dark:bg-violet-400/15 dark:text-violet-300', tinta: 'from-violet-500/[0.07]', borda: 'hover:border-violet-500/40' },
  azul: { icone: 'bg-sky-500/10 text-sky-600 dark:bg-sky-400/15 dark:text-sky-300', tinta: 'from-sky-500/[0.07]', borda: 'hover:border-sky-500/40' },
  rosa: { icone: 'bg-rose-500/10 text-rose-600 dark:bg-rose-400/15 dark:text-rose-300', tinta: 'from-rose-500/[0.06]', borda: 'hover:border-rose-500/40' },
  indigo: { icone: 'bg-indigo-500/10 text-indigo-600 dark:bg-indigo-400/15 dark:text-indigo-300', tinta: 'from-indigo-500/[0.07]', borda: 'hover:border-indigo-500/40' },
  ambar: { icone: 'bg-amber-500/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300', tinta: 'from-amber-500/[0.07]', borda: 'hover:border-amber-500/40' },
  esmeralda: { icone: 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300', tinta: 'from-emerald-500/[0.07]', borda: 'hover:border-emerald-500/40' }
}

const NuxtLink = resolveComponent('NuxtLink')
const ehLink = computed(() => !!props.to && !props.erro)
const ehBotao = computed(() => !ehLink.value && props.botao && !props.erro && !props.carregando)
/** Com cara de clicável (borda, sombra e seta no hover). */
const clicavel = computed(() => ehLink.value || ehBotao.value)
const raiz = computed(() => (ehLink.value ? NuxtLink : ehBotao.value ? 'button' : 'div'))

const variacao = computed(() => {
  const a = props.atual
  const b = props.anterior
  if (a == null || b == null || (a === 0 && b === 0)) return null
  if (b === 0) return { texto: 'novo', sentido: 1 }
  const pct = Math.round(((a - b) / b) * 100)
  return { texto: `${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct)}%`, sentido: Math.sign(pct) }
})

// Pílula suave: verde (bom), vermelho (ruim) ou neutra.
const classeVariacao = computed(() => {
  const s = variacao.value?.sentido ?? 0
  if (s === 0) return 'bg-muted text-muted-foreground'
  const bom = props.inverter ? s < 0 : s > 0
  return bom
    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
    : 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
})
</script>

<template>
  <component
    :is="raiz"
    :to="ehLink ? to : undefined"
    :type="ehBotao ? 'button' : undefined"
    class="group relative isolate flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card bg-gradient-to-br to-transparent to-60% p-4 text-left shadow-[0_1px_2px_rgb(15_23_42/0.04)] transition-[border-color,box-shadow,transform] duration-200"
    :class="[TONS[tom].tinta, clicavel ? [TONS[tom].borda, 'hover:shadow-[0_8px_24px_-12px_rgb(15_23_42/0.18)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 motion-safe:hover:-translate-y-0.5'] : '']"
    :title="dica || undefined"
    @click="ehBotao && emit('abrir')"
  >
    <div class="flex w-full min-w-0 items-center gap-2.5">
      <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" :class="TONS[tom].icone">
        <i :class="icone" class="fa-solid text-[13px]" aria-hidden="true" />
      </span>
      <p class="line-clamp-2 text-[13px] leading-tight text-muted-foreground">{{ rotulo }}</p>
      <i
        v-if="clicavel"
        class="fa-solid fa-arrow-right ml-auto -translate-x-1 text-[11px] text-muted-foreground opacity-0 transition duration-200 group-hover:translate-x-0 group-hover:opacity-100"
        aria-hidden="true"
      />
    </div>

    <div class="mt-3 min-h-[3.5rem]">
      <template v-if="carregando">
        <div class="h-7 w-16 rounded-md bg-muted motion-safe:animate-pulse" />
        <div class="mt-2.5 h-3 w-24 rounded bg-muted motion-safe:animate-pulse" />
      </template>
      <template v-else-if="erro">
        <p class="text-[28px] font-medium leading-none text-muted-foreground" title="Não foi possível carregar este número">—</p>
        <p class="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground" role="alert">
          <i class="fa-solid fa-triangle-exclamation text-[10px] text-amber-600 dark:text-amber-400" aria-hidden="true" />
          Não carregou.
          <button type="button" class="rounded text-foreground underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50" @click.prevent.stop="emit('tentar-de-novo')">
            Tentar de novo
          </button>
        </p>
      </template>
      <template v-else>
        <p class="truncate text-[28px] font-medium leading-none tracking-tight text-foreground tabular-nums">{{ valor }}</p>
        <div class="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            v-if="variacao"
            class="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] tabular-nums"
            :class="classeVariacao"
            :title="comparacao"
          >
            <i
              v-if="variacao.sentido !== 0"
              class="fa-solid text-[9px]"
              :class="variacao.sentido > 0 ? 'fa-arrow-up' : 'fa-arrow-down'"
              aria-hidden="true"
            />
            {{ variacao.texto }}
            <span class="sr-only">{{ comparacao }}</span>
          </span>
          <span v-if="detalhe" class="truncate text-xs text-muted-foreground">{{ detalhe }}</span>
        </div>
      </template>
    </div>
  </component>
</template>
