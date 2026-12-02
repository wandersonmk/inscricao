<script setup lang="ts">
/**
 * Cartão de número do dashboard (mesmo desenho do Agzap): rótulo com ícone,
 * número grande, variação contra o período anterior e uma linha de apoio.
 * Com `to` vira link. Com erro mostra "—" e "Tentar de novo", nunca 0.
 */
const props = defineProps<{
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
}>()
const emit = defineEmits<{ (e: 'tentar-de-novo'): void }>()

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

const classeVariacao = computed(() => {
  const s = variacao.value?.sentido ?? 0
  if (s === 0) return 'bg-muted text-muted-foreground'
  const bom = props.inverter ? s < 0 : s > 0
  return bom
    ? 'bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-300'
    : 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300'
})
</script>

<template>
  <component
    :is="raiz"
    :to="ehLink ? to : undefined"
    class="group flex min-w-0 flex-col rounded-2xl border border-border bg-card p-4 shadow-sm transition-[box-shadow,border-color] duration-200"
    :class="ehLink ? 'hover:border-violet-300/70 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:border-violet-500/40' : ''"
    :title="dica || undefined"
  >
    <div class="flex min-w-0 items-center gap-2.5">
      <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300">
        <i :class="icone" class="fa-solid text-[13px]" aria-hidden="true" />
      </span>
      <p class="line-clamp-2 text-[13px] leading-tight text-muted-foreground">{{ rotulo }}</p>
      <i
        v-if="ehLink"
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
        <p class="text-[28px] font-semibold leading-none text-muted-foreground" title="Não foi possível carregar este número">—</p>
        <p class="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-red-600 dark:text-red-300" role="alert">
          <i class="fa-solid fa-triangle-exclamation text-[10px]" aria-hidden="true" />
          Não carregou.
          <button type="button" class="rounded underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500" @click.prevent.stop="emit('tentar-de-novo')">
            Tentar de novo
          </button>
        </p>
      </template>
      <template v-else>
        <p class="truncate text-[28px] font-semibold leading-none tabular-nums">{{ valor }}</p>
        <div class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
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
          <span v-if="detalhe" class="truncate text-xs text-muted-foreground">{{ detalhe }}</span>
        </div>
      </template>
    </div>
  </component>
</template>
