<script setup lang="ts">
/**
 * Vendas por dia em R$, barras empilhadas no molde do GraficoDias: vendido
 * (pagamento confirmado) embaixo e a receber (aguardando pagamento) em cima.
 * Passe o mouse ou toque numa barra para ver o dia e os valores. O maior dia
 * leva o total em cima.
 */
type DiaVenda = { dia: string, confirmado: number, aguardando: number }

const props = defineProps<{
  dias: DiaVenda[]
}>()

// Cores conferidas (contraste e daltonismo) no tema claro e no escuro.
const COR_VENDIDO = 'bg-violet-600 dark:bg-violet-500'
const COR_RECEBER = 'bg-amber-600'

const ativo = ref<number | null>(null)

const total = (d: DiaVenda) => d.confirmado + d.aguardando
const maior = computed(() => Math.max(0, ...props.dias.map(total)))
const indiceMaior = computed(() => (maior.value > 0 ? props.dias.findIndex(d => total(d) === maior.value) : -1))

const dataCurta = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })
const dataLonga = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })
const comoData = (dia: string) => new Date(`${dia}T12:00:00-03:00`)

function altura(valor: number) {
  if (!maior.value || !valor) return '0%'
  return `${Math.max(4, (valor / maior.value) * 100)}%`
}

/** Com muitos dias o valor do maior encosta para dentro nas pontas, para não sair do cartão. */
function alinharRotulo(i: number) {
  const n = props.dias.length
  if (n <= 7) return 'left-1/2 -translate-x-1/2'
  return i < n * 0.2 ? 'left-0' : i >= n * 0.8 ? 'right-0' : 'left-1/2 -translate-x-1/2'
}

/** Rótulos do eixo: todos até 7 dias; com mais, um por semana e o último. */
const rotulos = computed(() => {
  const n = props.dias.length
  return props.dias.map((d, i) => (n <= 7 || i === n - 1 || (n - 1 - i) % 7 === 0 ? dataCurta.format(comoData(d.dia)) : ''))
})

const dica = computed(() => {
  const i = ativo.value
  if (i === null || !props.dias[i]) return null
  const d = props.dias[i]!
  // Nas pontas a dica encosta para dentro, para não sair do cartão.
  const n = props.dias.length
  const alinhar = i < n * 0.2 ? 'translate-x-0' : i >= n * 0.8 ? '-translate-x-full' : '-translate-x-1/2'
  const esquerda = alinhar === 'translate-x-0' ? `${(i / n) * 100}%` : alinhar === '-translate-x-full' ? `${((i + 1) / n) * 100}%` : `${((i + 0.5) / n) * 100}%`
  return {
    texto: dataLonga.format(comoData(d.dia)).replace('.', ''),
    vendido: formatarMoeda(d.confirmado),
    receber: formatarMoeda(d.aguardando),
    esquerda,
    alinhar
  }
})
</script>

<template>
  <figure class="min-w-0">
    <!-- Legenda -->
    <figcaption class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span class="inline-flex items-center gap-1.5">
        <span class="h-2.5 w-2.5 rounded-sm" :class="COR_VENDIDO" aria-hidden="true" />
        Vendido
      </span>
      <span class="inline-flex items-center gap-1.5">
        <span class="h-2.5 w-2.5 rounded-sm" :class="COR_RECEBER" aria-hidden="true" />
        A receber
      </span>
    </figcaption>

    <div class="relative mt-7 h-32" aria-hidden="true" @mouseleave="ativo = null">
      <!-- Dica do dia (mouse ou toque) -->
      <div
        v-if="dica"
        class="pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-md border border-border bg-card px-2.5 py-1.5 text-xs shadow-lg"
        :class="dica.alinhar"
        :style="{ left: dica.esquerda }"
      >
        <p class="text-muted-foreground">{{ dica.texto }}</p>
        <p class="mt-1 flex items-center gap-1.5">
          <span class="h-2 w-2 rounded-sm" :class="COR_VENDIDO" />
          Vendido
          <span class="ml-auto pl-3 font-medium tabular-nums">{{ dica.vendido }}</span>
        </p>
        <p class="mt-0.5 flex items-center gap-1.5">
          <span class="h-2 w-2 rounded-sm" :class="COR_RECEBER" />
          A receber
          <span class="ml-auto pl-3 font-medium tabular-nums">{{ dica.receber }}</span>
        </p>
      </div>

      <p v-if="!maior" class="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-xs text-muted-foreground">
        Nenhuma venda nestes dias.
      </p>

      <div class="flex h-full items-end gap-[2px] border-b border-border">
        <button
          v-for="(d, i) in dias"
          :key="d.dia"
          type="button"
          tabindex="-1"
          class="relative flex h-full min-w-0 flex-1 items-end justify-center"
          @mouseenter="ativo = i"
          @click="ativo = ativo === i ? null : i"
        >
          <span
            v-if="i === indiceMaior && ativo === null"
            class="absolute whitespace-nowrap text-[11px] tabular-nums text-muted-foreground"
            :class="alinharRotulo(i)"
            :style="{ bottom: `calc(${altura(total(d))} + 4px)` }"
          >{{ formatarMoeda(total(d)) }}</span>
          <!-- Vendido embaixo, a receber em cima, com 2px de folga entre eles -->
          <span
            class="flex w-full max-w-[28px] flex-col-reverse gap-[2px] overflow-hidden rounded-t-[4px] transition-[height,opacity] duration-300"
            :class="ativo !== null && ativo !== i ? 'opacity-40' : ''"
            :style="{ height: altura(total(d)) }"
          >
            <span v-if="d.confirmado > 0" class="min-h-[2px] basis-0" :class="COR_VENDIDO" :style="{ flexGrow: d.confirmado }" />
            <span v-if="d.aguardando > 0" class="min-h-[2px] basis-0" :class="COR_RECEBER" :style="{ flexGrow: d.aguardando }" />
          </span>
        </button>
      </div>
    </div>

    <div class="mt-1.5 flex gap-[2px] text-[10px] text-muted-foreground" aria-hidden="true">
      <span v-for="(r, i) in rotulos" :key="i" class="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center">{{ r }}</span>
    </div>

    <!-- Para leitor de tela: os valores em tabela -->
    <table class="sr-only">
      <caption>Vendas por dia</caption>
      <thead>
        <tr>
          <th scope="col">Dia</th>
          <th scope="col">Vendido</th>
          <th scope="col">A receber</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="d in dias" :key="d.dia">
          <th scope="row">{{ dataLonga.format(comoData(d.dia)) }}</th>
          <td>{{ formatarMoeda(d.confirmado) }}</td>
          <td>{{ formatarMoeda(d.aguardando) }}</td>
        </tr>
      </tbody>
    </table>
  </figure>
</template>
