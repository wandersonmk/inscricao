<script setup lang="ts">
// Lista de barras horizontais do dashboard de formulários
// (<PainelFormulariosBarras :itens :unidade />): rótulo e número em texto,
// barra em degradê violeta (ou a cor do item) proporcional ao maior valor.
// Cuida de carregando, erro e vazio.
export interface ItemBarra {
  chave: string
  rotulo: string
  valor: number
  /** Texto curto ao lado do número (ex.: "· 3 respostas"). */
  detalhe?: string
  /** Ícone Font Awesome completo (ex.: "fa-brands fa-instagram"). */
  icone?: string
  /** Classe da barra no lugar do degradê padrão. */
  cor?: string
}

const props = withDefaults(defineProps<{
  itens: ItemBarra[]
  /** [singular, plural] para a dica. */
  unidade: [string, string]
  vazio?: string
  /** Mostra também a % sobre este total. */
  total?: number | null
  /** Quantos aparecem antes do "ver todos". */
  limite?: number
  carregando?: boolean
  erro?: boolean
}>(), { vazio: 'Nada no período.', total: null, limite: 8, carregando: false, erro: false })

const emit = defineEmits<{ 'tentar-de-novo': [] }>()

const todos = ref(false)
const visiveis = computed(() => (todos.value ? props.itens : props.itens.slice(0, props.limite)))
const maior = computed(() => Math.max(1, ...props.itens.map(i => i.valor)))

function pct(valor: number) {
  return props.total ? Math.round((valor / props.total) * 100) : null
}
function dica(item: ItemBarra) {
  const p = pct(item.valor)
  return `${item.rotulo}: ${item.valor} ${item.valor === 1 ? props.unidade[0] : props.unidade[1]}${p === null ? '' : ` (${p}%)`}`
}
</script>

<template>
  <div>
    <div v-if="carregando" class="space-y-3">
      <div v-for="n in 4" :key="n" class="h-8 rounded-lg bg-muted motion-safe:animate-pulse" />
    </div>
    <p v-else-if="erro" class="py-6 text-center text-sm text-muted-foreground">
      Não carregou.
      <button type="button" class="underline underline-offset-2" @click="emit('tentar-de-novo')">Tentar de novo</button>
    </p>
    <p v-else-if="!itens.length" class="py-6 text-center text-sm text-muted-foreground">{{ vazio }}</p>
    <template v-else>
      <ul class="space-y-3">
        <li v-for="item in visiveis" :key="item.chave" :title="dica(item)">
          <div class="flex items-center justify-between gap-3 text-sm">
            <span class="flex min-w-0 items-center gap-2">
              <i v-if="item.icone" :class="item.icone" class="w-4 shrink-0 text-center text-[13px] text-muted-foreground" aria-hidden="true" />
              <span class="truncate">{{ item.rotulo }}</span>
            </span>
            <span class="shrink-0 tabular-nums">
              {{ item.valor }}
              <span v-if="pct(item.valor) !== null" class="text-xs text-muted-foreground">· {{ pct(item.valor) }}%</span>
              <span v-if="item.detalhe" class="text-xs text-muted-foreground">{{ item.detalhe }}</span>
            </span>
          </div>
          <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <div
              class="h-full rounded-full transition-[width] duration-500"
              :class="item.cor || 'bg-gradient-to-r from-violet-600 to-fuchsia-500 dark:from-violet-500 dark:to-fuchsia-400'"
              :style="{ width: `${Math.max(item.valor > 0 ? 3 : 0, (item.valor / maior) * 100)}%` }"
            />
          </div>
        </li>
      </ul>
      <button
        v-if="itens.length > limite"
        type="button"
        class="mt-3 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-violet-700 transition-colors hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300 dark:hover:bg-violet-500/10"
        @click="todos = !todos"
      >
        {{ todos ? 'Mostrar menos' : `Ver todos (${itens.length})` }}
        <i class="fa-solid text-[10px]" :class="todos ? 'fa-chevron-up' : 'fa-chevron-down'" aria-hidden="true" />
      </button>
    </template>
  </div>
</template>
