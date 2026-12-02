<script setup lang="ts">
/**
 * Cartão de número do dashboard: fundo em degradê (uma cor por cartão), rótulo
 * com ícone, número grande, variação contra o período anterior e uma linha de
 * apoio. Com `to` vira link. Com erro mostra "—" e "Tentar de novo", nunca 0.
 * Texto sempre branco: as cores foram escolhidas com contraste de 4,5:1 ou mais.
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
const emit = defineEmits<{ (e: 'tentar-de-novo'): void }>()

const TONS: Record<TomKpi, { fundo: string, sombra: string }> = {
  violeta: { fundo: 'from-violet-600 to-fuchsia-600', sombra: 'shadow-[0_16px_32px_-18px_rgb(124_58_237/0.9)]' },
  azul: { fundo: 'from-blue-600 to-cyan-700', sombra: 'shadow-[0_16px_32px_-18px_rgb(37_99_235/0.9)]' },
  rosa: { fundo: 'from-rose-600 to-pink-700', sombra: 'shadow-[0_16px_32px_-18px_rgb(225_29_72/0.85)]' },
  indigo: { fundo: 'from-indigo-600 to-purple-600', sombra: 'shadow-[0_16px_32px_-18px_rgb(79_70_229/0.9)]' },
  ambar: { fundo: 'from-amber-700 to-orange-700', sombra: 'shadow-[0_16px_32px_-18px_rgb(194_65_12/0.85)]' },
  esmeralda: { fundo: 'from-emerald-700 to-cyan-700', sombra: 'shadow-[0_16px_32px_-18px_rgb(4_120_87/0.9)]' }
}

const NuxtLink = resolveComponent('NuxtLink')
const ehLink = computed(() => !!props.to && !props.erro)
const raiz = computed(() => (ehLink.value ? NuxtLink : 'div'))

const variacao = computed(() => {
  const a = props.atual
  const b = props.anterior
  if (a == null || b == null || (a === 0 && b === 0)) return null
  if (b === 0) return { texto: 'novo', sentido: 1 }
  const pct = Math.round(((a - b) / b) * 100)
  return { texto: `${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct)}%`, sentido: Math.sign(pct) }
})

// Pílula branca com texto verde (bom) ou vermelho (ruim): legível em qualquer degradê.
const classeVariacao = computed(() => {
  const s = variacao.value?.sentido ?? 0
  if (s === 0) return 'bg-white/20 text-white'
  const bom = props.inverter ? s < 0 : s > 0
  return bom ? 'bg-white text-emerald-700' : 'bg-white text-rose-700'
})
</script>

<template>
  <component
    :is="raiz"
    :to="ehLink ? to : undefined"
    class="group relative isolate flex min-w-0 flex-col overflow-hidden rounded-2xl bg-gradient-to-br p-4 text-white ring-1 ring-inset ring-white/10 transition-[transform,box-shadow,filter] duration-200"
    :class="[TONS[tom].fundo, TONS[tom].sombra, ehLink ? 'hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 motion-safe:hover:-translate-y-0.5' : '']"
    :title="dica || undefined"
  >
    <!-- Brilho e ícone grande ao fundo (só enfeite) -->
    <span class="pointer-events-none absolute -right-10 -top-14 -z-10 h-36 w-36 rounded-full bg-white/25 blur-2xl" aria-hidden="true" />
    <span class="pointer-events-none absolute -bottom-20 -left-12 -z-10 h-36 w-36 rounded-full bg-black/15 blur-2xl" aria-hidden="true" />
    <i
      :class="icone"
      class="fa-solid pointer-events-none absolute -bottom-3 -right-1 -z-10 -rotate-12 text-[68px] text-white/[0.12]"
      aria-hidden="true"
    />

    <div class="flex min-w-0 items-center gap-2.5">
      <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/20 ring-1 ring-inset ring-white/25">
        <i :class="icone" class="fa-solid text-[13px]" aria-hidden="true" />
      </span>
      <p class="line-clamp-2 text-[13px] leading-tight text-white/95">{{ rotulo }}</p>
      <i
        v-if="ehLink"
        class="fa-solid fa-arrow-right ml-auto -translate-x-1 text-[11px] text-white/90 opacity-0 transition duration-200 group-hover:translate-x-0 group-hover:opacity-100"
        aria-hidden="true"
      />
    </div>

    <div class="mt-3 min-h-[3.5rem]">
      <template v-if="carregando">
        <div class="h-7 w-16 rounded-md bg-white/25 motion-safe:animate-pulse" />
        <div class="mt-2.5 h-3 w-24 rounded bg-white/20 motion-safe:animate-pulse" />
      </template>
      <template v-else-if="erro">
        <p class="text-[28px] font-medium leading-none text-white/80" title="Não foi possível carregar este número">—</p>
        <p class="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-white" role="alert">
          <i class="fa-solid fa-triangle-exclamation text-[10px]" aria-hidden="true" />
          Não carregou.
          <button type="button" class="rounded underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white" @click.prevent.stop="emit('tentar-de-novo')">
            Tentar de novo
          </button>
        </p>
      </template>
      <template v-else>
        <p class="truncate text-[28px] font-medium leading-none tracking-tight">{{ valor }}</p>
        <div class="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            v-if="variacao"
            class="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums"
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
          <span v-if="detalhe" class="truncate text-xs text-white/90">{{ detalhe }}</span>
        </div>
      </template>
    </div>
  </component>
</template>
