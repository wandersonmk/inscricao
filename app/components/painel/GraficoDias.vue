<script setup lang="ts">
/**
 * Barras por dia, uma série só (o título diz o que é). Passe o mouse ou toque
 * numa barra para ver o dia e o número. O maior dia leva o número em cima.
 */
const props = defineProps<{
  titulo: string
  dias: { dia: string, valor: number }[]
  /** [singular, plural], ex.: ['inscrição', 'inscrições'] */
  unidade: [string, string]
}>()

const ativo = ref<number | null>(null)

const maior = computed(() => Math.max(0, ...props.dias.map(d => d.valor)))
const indiceMaior = computed(() => (maior.value > 0 ? props.dias.findIndex(d => d.valor === maior.value) : -1))

const dataCurta = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })
const dataLonga = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })
const comoData = (dia: string) => new Date(`${dia}T12:00:00-03:00`)

function altura(valor: number) {
  if (!maior.value || !valor) return '0%'
  return `${Math.max(4, (valor / maior.value) * 100)}%`
}

function quantos(valor: number) {
  return `${valor} ${valor === 1 ? props.unidade[0] : props.unidade[1]}`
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
  return { texto: dataLonga.format(comoData(d.dia)).replace('.', ''), valor: quantos(d.valor), esquerda, alinhar }
})
</script>

<template>
  <figure class="min-w-0">
    <figcaption class="text-sm text-muted-foreground">{{ titulo }}</figcaption>

    <div class="relative mt-6 h-32" aria-hidden="true" @mouseleave="ativo = null">
      <!-- Dica do dia (mouse ou toque) -->
      <div
        v-if="dica"
        class="pointer-events-none absolute -top-6 z-10 whitespace-nowrap rounded-md border border-border bg-card px-2 py-1 text-xs shadow-lg"
        :class="dica.alinhar"
        :style="{ left: dica.esquerda }"
      >
        <span class="text-muted-foreground">{{ dica.texto }}</span>
        <span class="ml-1.5 font-medium">{{ dica.valor }}</span>
      </div>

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
            class="absolute left-1/2 -translate-x-1/2 text-[11px] tabular-nums text-muted-foreground"
            :style="{ bottom: `calc(${altura(d.valor)} + 4px)` }"
          >{{ d.valor }}</span>
          <span
            class="w-full max-w-[28px] rounded-t-[4px] bg-violet-600 transition-[height,opacity] duration-300 dark:bg-violet-500"
            :class="ativo !== null && ativo !== i ? 'opacity-40' : ''"
            :style="{ height: altura(d.valor) }"
          />
        </button>
      </div>
    </div>

    <div class="mt-1.5 flex gap-[2px] text-[10px] text-muted-foreground" aria-hidden="true">
      <span v-for="(r, i) in rotulos" :key="i" class="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center">{{ r }}</span>
    </div>

    <!-- Para leitor de tela: os números em tabela -->
    <table class="sr-only">
      <caption>{{ titulo }}</caption>
      <tbody>
        <tr v-for="d in dias" :key="d.dia">
          <th scope="row">{{ dataLonga.format(comoData(d.dia)) }}</th>
          <td>{{ quantos(d.valor) }}</td>
        </tr>
      </tbody>
    </table>
  </figure>
</template>

