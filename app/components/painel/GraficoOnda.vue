<script setup lang="ts">
/**
 * Gráfico de onda feito à mão em SVG (sem biblioteca): área com curva suave,
 * linha de 2px e preenchimento em degradê que some para baixo.
 *
 * - Uma escala só, começando no zero, com 3 ou 4 linhas de grade discretas.
 * - Curva monotônica (a mesma ideia do "monotone" do d3): passa por todos os
 *   pontos, não inventa pico acima do valor real nem desce abaixo de zero.
 * - Mouse, dedo ou setas do teclado: uma linha vertical acha o dia mais perto
 *   e a dica mostra todas as séries daquele dia.
 * - Com 2 séries ou mais aparece a legenda. Os números também ficam numa
 *   tabela escondida, para leitor de tela.
 * Cores conferidas (contraste e daltonismo) no tema claro e no escuro.
 */
export type CorOnda = 'violeta' | 'rosa' | 'ambar'
export interface SerieOnda {
  nome: string
  valores: number[]
  cor: CorOnda
}

const props = withDefaults(defineProps<{
  /** Nome do gráfico (tabela escondida e leitor de tela). */
  titulo: string
  /** Dias "AAAA-MM-DD", na ordem. */
  dias: string[]
  series: SerieOnda[]
  /** Valor por extenso (dica e tabela). */
  formatar: (valor: number) => string
  /** Marcas do eixo Y e número do maior dia (curto). Sem isto usa o número puro. */
  formatarEixo?: (valor: number) => string
  /** Contagem de pessoas: marcas do eixo só em números inteiros. */
  inteiro?: boolean
  /** Altura da área do gráfico, em px (sem as datas embaixo). */
  altura?: number
  /** A dica mostra também a soma das séries. */
  total?: boolean
  /** Texto no meio quando tudo é zero. */
  vazio?: string
}>(), {
  formatarEixo: undefined,
  inteiro: false,
  altura: 150,
  total: false,
  vazio: undefined
})

// Cor de cada série em variável CSS (--serie), trocada no escuro.
const CORES: Record<CorOnda, string> = {
  violeta: '[--serie:#7c3aed] dark:[--serie:#8b5cf6]',
  rosa: '[--serie:#db2777] dark:[--serie:#ec4899]',
  ambar: '[--serie:#d97706] dark:[--serie:#d97706]'
}

const id = useId().replace(/[^\w-]/g, '')
const caixa = ref<HTMLElement | null>(null)
const largura = ref(0)
const ativo = ref<number | null>(null)

let observador: ResizeObserver | undefined
function foraDoGrafico(e: PointerEvent) {
  if (ativo.value !== null && caixa.value && !caixa.value.contains(e.target as Node)) ativo.value = null
}
onMounted(() => {
  if (!caixa.value) return
  largura.value = caixa.value.clientWidth
  observador = new ResizeObserver(([e]) => { if (e) largura.value = Math.round(e.contentRect.width) })
  observador.observe(caixa.value)
  window.addEventListener('pointerdown', foraDoGrafico)
})
onBeforeUnmount(() => {
  observador?.disconnect()
  window.removeEventListener('pointerdown', foraDoGrafico)
})

// ---- Escala ---------------------------------------------------------------
/** Passo "redondo" (1, 2, 2,5, 5, 10 × potência de 10). */
function passoRedondo(bruto: number) {
  if (bruto <= 0) return 1
  const potencia = 10 ** Math.floor(Math.log10(bruto))
  const f = bruto / potencia
  const passo = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * potencia
  return props.inteiro ? Math.max(1, Math.ceil(passo)) : passo
}

const escala = computed(() => {
  const maior = Math.max(0, ...props.series.flatMap(s => s.valores))
  const passo = passoRedondo(maior / 3)
  const teto = maior > 0 ? Math.ceil(maior / passo - 1e-9) * passo : passo
  const marcas: number[] = []
  for (let v = 0; v <= teto + passo / 1000; v += passo) marcas.push(Math.round(v * 100) / 100)
  return { maior, teto, marcas: maior > 0 ? marcas : [0] }
})

const textoEixo = (v: number) => (props.formatarEixo ? props.formatarEixo(v) : String(v))

// ---- Geometria (px) -------------------------------------------------------
const TOPO = 22 // folga para o número do maior dia
const FAIXA_DATAS = 22
const DIREITA = 6

const geo = computed(() => {
  const W = Math.max(largura.value, 120)
  const esquerda = Math.max(22, ...escala.value.marcas.map(m => textoEixo(m).length * 6 + 10))
  const base = props.altura
  const n = props.dias.length
  const larguraUtil = W - esquerda - DIREITA
  const x = (i: number) => (n <= 1 ? esquerda + larguraUtil / 2 : esquerda + (i * larguraUtil) / (n - 1))
  const y = (v: number) => base - (v / escala.value.teto) * (base - TOPO)
  return { W, H: base + FAIXA_DATAS, esquerda, base, n, larguraUtil, x, y }
})

/** Curva suave monotônica (Fritsch-Carlson) por pontos já em px. */
function curva(pontos: { x: number, y: number }[]) {
  const n = pontos.length
  if (!n) return ''
  const p = (i: number) => pontos[i]!
  if (n === 1) return `M${p(0).x},${p(0).y}`
  const h: number[] = []
  const s: number[] = []
  for (let i = 0; i < n - 1; i++) {
    h.push(p(i + 1).x - p(i).x)
    s.push((p(i + 1).y - p(i).y) / (h[i] || 1))
  }
  const m: number[] = new Array(n).fill(0)
  for (let i = 1; i < n - 1; i++) {
    const s0 = s[i - 1]!
    const s1 = s[i]!
    if (s0 * s1 <= 0) continue
    const h0 = h[i - 1]!
    const h1 = h[i]!
    const meio = (s0 * h1 + s1 * h0) / (h0 + h1)
    m[i] = (Math.sign(s0) + Math.sign(s1)) * Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(meio))
  }
  m[0] = n > 2 ? (3 * s[0]! - m[1]!) / 2 : s[0]!
  m[n - 1] = n > 2 ? (3 * s[n - 2]! - m[n - 2]!) / 2 : s[n - 2]!
  // Nas pontas, sem passar do vizinho (mantém monotônica).
  if (Math.sign(m[0]) !== Math.sign(s[0]!)) m[0] = 0
  if (Math.sign(m[n - 1]!) !== Math.sign(s[n - 2]!)) m[n - 1] = 0

  let d = `M${p(0).x.toFixed(1)},${p(0).y.toFixed(1)}`
  for (let i = 0; i < n - 1; i++) {
    const t = h[i]! / 3
    d += `C${(p(i).x + t).toFixed(1)},${(p(i).y + m[i]! * t).toFixed(1)} ${(p(i + 1).x - t).toFixed(1)},${(p(i + 1).y - m[i + 1]! * t).toFixed(1)} ${p(i + 1).x.toFixed(1)},${p(i + 1).y.toFixed(1)}`
  }
  return d
}

const desenho = computed(() => {
  const g = geo.value
  return props.series.map((serie, k) => {
    const pontos = serie.valores.map((v, i) => ({ x: g.x(i), y: g.y(v) }))
    const linha = curva(pontos)
    const ultimo = pontos[pontos.length - 1]
    const area = pontos.length > 1 ? `${linha}L${ultimo!.x.toFixed(1)},${g.base}L${pontos[0]!.x.toFixed(1)},${g.base}Z` : ''
    return { ...serie, k, pontos, linha, area, ultimo, classe: CORES[serie.cor], gradiente: `${id}-onda-${k}` }
  })
})

/** Força do degradê: mais fraca quando as áreas se sobrepõem. */
const forca = computed(() => (props.series.length > 1 ? 0.8 : 1))

/** Número só no maior dia da 1ª série (rótulo seletivo, nunca em todos). */
const rotuloMaior = computed(() => {
  const serie = desenho.value[0]
  if (!serie || escala.value.maior <= 0) return null
  const maior = Math.max(...serie.valores)
  if (maior <= 0) return null
  const i = serie.valores.indexOf(maior)
  const ponto = serie.pontos[i]!
  const g = geo.value
  const ancora = ponto.x < g.esquerda + 24 ? 'start' : ponto.x > g.W - 30 ? 'end' : 'middle'
  // Curto (como no eixo): "17", "R$ 2,1 mil". O valor exato fica na dica e na tabela.
  return { x: ponto.x, y: ponto.y - 9, texto: textoEixo(maior), ancora, i }
})

// ---- Datas embaixo --------------------------------------------------------
const dataCurta = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })
const dataLonga = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })
const comoData = (dia: string) => new Date(`${dia}T12:00:00-03:00`)
const diaLongo = (dia: string) => dataLonga.format(comoData(dia)).replace('.', '')

/** Até 7 dias, todos; com mais, um por semana contando do último. Cabe na largura. */
const datas = computed(() => {
  const g = geo.value
  const n = g.n
  const salto = n <= 7 ? 1 : 7
  let passo = salto
  const cabem = Math.max(2, Math.floor(g.larguraUtil / 42))
  while (Math.ceil(n / passo) > cabem) passo += salto
  const lista: { x: number, texto: string, ancora: string }[] = []
  props.dias.forEach((dia, i) => {
    if ((n - 1 - i) % passo !== 0) return
    const x = g.x(i)
    const ancora = x < g.esquerda + 16 ? 'start' : x > g.W - DIREITA - 16 ? 'end' : 'middle'
    lista.push({ x, texto: dataCurta.format(comoData(dia)), ancora })
  })
  return lista
})

// ---- Interação ------------------------------------------------------------
function indicePorX(px: number) {
  const g = geo.value
  if (g.n <= 1) return 0
  const i = Math.round(((px - g.esquerda) / g.larguraUtil) * (g.n - 1))
  return Math.min(g.n - 1, Math.max(0, i))
}
function aoMover(e: PointerEvent) {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  ativo.value = indicePorX(e.clientX - r.left)
}
function aoSair(e: PointerEvent) {
  if (e.pointerType === 'mouse') ativo.value = null
}
/** Teclado: ao chegar no gráfico já mostra o último dia. */
function aoFocar() {
  if (ativo.value === null && geo.value.n) ativo.value = geo.value.n - 1
}
function aoTeclar(e: KeyboardEvent) {
  const n = geo.value.n
  if (!n) return
  const atual = ativo.value ?? n - 1
  const novo = { ArrowLeft: atual - 1, ArrowRight: atual + 1, Home: 0, End: n - 1 }[e.key]
  if (novo === undefined) return
  e.preventDefault()
  ativo.value = Math.min(n - 1, Math.max(0, novo))
}

const dica = computed(() => {
  const i = ativo.value
  if (i === null || !props.dias[i]) return null
  const g = geo.value
  const x = g.x(i)
  const linhas = desenho.value.map(s => ({ nome: s.nome, valor: props.formatar(s.valores[i] ?? 0), classe: s.classe, y: s.pontos[i]!.y }))
  const soma = props.series.reduce((t, s) => t + (s.valores[i] ?? 0), 0)
  // A dica fica na metade do gráfico onde os pontos não estão.
  const maisAlto = Math.min(...linhas.map(l => l.y))
  const embaixo = maisAlto < TOPO + (g.base - TOPO) * 0.5
  return {
    x,
    dia: diaLongo(props.dias[i]!),
    linhas,
    total: props.total ? props.formatar(soma) : null,
    // Ancora proporcional: na ponta esquerda abre para a direita e vice-versa (nunca sai do cartão).
    estilo: {
      left: `${x}px`,
      transform: `translateX(-${(x / g.W) * 100}%)`,
      ...(embaixo ? { bottom: `${FAIXA_DATAS + 8}px` } : { top: '2px' })
    }
  }
})

const anuncio = computed(() => {
  const d = dica.value
  if (!d) return ''
  return `${d.dia}: ${d.linhas.map(l => `${l.nome} ${l.valor}`).join(', ')}${d.total ? `, total ${d.total}` : ''}`
})
</script>

<template>
  <div class="min-w-0">
    <!-- Legenda (2 séries ou mais) -->
    <ul v-if="series.length > 1" class="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <li v-for="s in desenho" :key="s.nome" class="inline-flex items-center gap-1.5" :class="s.classe">
        <span class="h-2.5 w-2.5 rounded-[3px] bg-[var(--serie)]" aria-hidden="true" />
        {{ s.nome }}
      </li>
    </ul>

    <div
      ref="caixa"
      class="onda relative select-none rounded-lg outline-none [--onda:0.34] focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 focus-visible:ring-offset-card dark:[--onda:0.42]"
      :style="{ height: `${geo.H}px` }"
      tabindex="0"
      role="group"
      :aria-label="`${titulo}. Use as setas para ver cada dia.`"
      @pointermove="aoMover"
      @pointerdown="aoMover"
      @pointerleave="aoSair"
      @keydown="aoTeclar"
      @focus="aoFocar"
      @blur="ativo = null"
    >
      <svg v-if="largura" :width="geo.W" :height="geo.H" class="block overflow-visible" aria-hidden="true">
        <!-- Grade: linhas finas e contínuas, uma cor acima do fundo -->
        <g>
          <template v-for="m in escala.marcas" :key="m">
            <line
              :x1="geo.esquerda"
              :x2="geo.W"
              :y1="Math.round(geo.y(m)) + 0.5"
              :y2="Math.round(geo.y(m)) + 0.5"
              class="stroke-border"
              :class="m === 0 ? 'eixo' : ''"
              stroke-width="1"
            />
            <text
              :x="geo.esquerda - 8"
              :y="geo.y(m) + 3.5"
              text-anchor="end"
              class="fill-muted-foreground text-[10px] tabular-nums"
            >{{ textoEixo(m) }}</text>
          </template>
        </g>

        <!-- Séries: área em degradê + linha de 2px -->
        <g v-for="s in desenho" :key="s.nome" :class="s.classe">
          <linearGradient :id="s.gradiente" gradientUnits="userSpaceOnUse" x1="0" :y1="TOPO" x2="0" :y2="geo.base">
            <stop offset="0%" :style="{ stopColor: 'var(--serie)', stopOpacity: `calc(var(--onda) * ${forca})` }" />
            <stop offset="55%" :style="{ stopColor: 'var(--serie)', stopOpacity: `calc(var(--onda) * ${forca} * 0.4)` }" />
            <stop offset="100%" :style="{ stopColor: 'var(--serie)', stopOpacity: 0 }" />
          </linearGradient>
          <g class="entrar" :style="{ animationDelay: `${s.k * 120}ms` }">
            <path v-if="s.area" :d="s.area" :fill="`url(#${s.gradiente})`" />
            <path
              :d="s.linha"
              fill="none"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="linha"
              :style="{ stroke: 'var(--serie)' }"
            />
          </g>
        </g>

        <!-- Último dia: ponto com anel da cor do cartão -->
        <g v-if="ativo === null">
          <circle
            v-for="s in desenho"
            :key="s.nome"
            :class="s.classe"
            :cx="s.ultimo?.x"
            :cy="s.ultimo?.y"
            r="3.5"
            stroke-width="2"
            :style="{ fill: 'var(--serie)', stroke: 'hsl(var(--card))' }"
          />
        </g>

        <!-- Número do maior dia -->
        <text
          v-if="rotuloMaior && ativo === null"
          :x="rotuloMaior.x"
          :y="rotuloMaior.y"
          :text-anchor="rotuloMaior.ancora"
          class="fill-foreground text-[11px] font-medium tabular-nums"
        >{{ rotuloMaior.texto }}</text>

        <!-- Linha que segue o mouse e os pontos do dia -->
        <g v-if="dica">
          <line :x1="dica.x" :x2="dica.x" :y1="TOPO - 8" :y2="geo.base" class="stroke-muted-foreground/40" stroke-width="1" />
          <circle
            v-for="(l, k) in dica.linhas"
            :key="k"
            :class="l.classe"
            :cx="dica.x"
            :cy="l.y"
            r="4.5"
            stroke-width="2"
            :style="{ fill: 'var(--serie)', stroke: 'hsl(var(--card))' }"
          />
        </g>

        <!-- Datas -->
        <text
          v-for="d in datas"
          :key="d.texto"
          :x="d.x"
          :y="geo.base + 16"
          :text-anchor="d.ancora"
          class="fill-muted-foreground text-[10px] tabular-nums"
          :class="dica && Math.abs(d.x - dica.x) < 1 ? 'fill-foreground' : ''"
        >{{ d.texto }}</text>
      </svg>

      <p
        v-if="vazio && escala.maior <= 0"
        class="pointer-events-none absolute inset-x-0 text-center text-xs text-muted-foreground"
        :style="{ top: `${(geo.base - TOPO) / 2}px` }"
      >
        {{ vazio }}
      </p>

      <!-- Dica do dia: o valor vem primeiro, o nome da série depois -->
      <div
        v-if="dica"
        class="pointer-events-none absolute z-10 min-w-[9.5rem] whitespace-nowrap rounded-xl border border-border bg-card/95 px-3 py-2 text-xs shadow-[0_1px_2px_rgb(0_0_0/0.06),0_12px_28px_-12px_rgb(76_29_149/0.35)] backdrop-blur"
        :style="dica.estilo"
      >
        <p class="text-[11px] text-muted-foreground">{{ dica.dia }}</p>
        <p v-for="l in dica.linhas" :key="l.nome" class="mt-1 flex items-center gap-2" :class="l.classe">
          <span class="h-[2px] w-3 rounded-full bg-[var(--serie)]" aria-hidden="true" />
          <span class="font-medium tabular-nums text-foreground">{{ l.valor }}</span>
          <span class="ml-auto pl-3 text-muted-foreground">{{ l.nome }}</span>
        </p>
        <p v-if="dica.total" class="mt-1.5 flex items-center gap-2 border-t border-border pt-1.5">
          <span class="font-medium tabular-nums text-foreground">{{ dica.total }}</span>
          <span class="ml-auto pl-3 text-muted-foreground">Total</span>
        </p>
      </div>
    </div>

    <p class="sr-only" aria-live="polite">{{ anuncio }}</p>

    <!-- Para leitor de tela: os números em tabela -->
    <table class="sr-only">
      <caption>{{ titulo }}</caption>
      <thead>
        <tr>
          <th scope="col">Dia</th>
          <th v-for="s in series" :key="s.nome" scope="col">{{ s.nome }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(dia, i) in dias" :key="dia">
          <th scope="row">{{ diaLongo(dia) }}</th>
          <td v-for="s in series" :key="s.nome">{{ formatar(s.valores[i] ?? 0) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
/* Deslizar o dedo na horizontal mexe na dica; na vertical, rola a página. */
.onda {
  touch-action: pan-y;
}
.eixo {
  stroke: hsl(var(--muted-foreground) / 0.35);
}
.linha {
  filter: drop-shadow(0 4px 6px color-mix(in srgb, var(--serie) 35%, transparent));
}

/* Entrada: a onda sobe do eixo. Só para quem não pediu menos movimento. */
@media (prefers-reduced-motion: no-preference) {
  .entrar {
    transform-box: fill-box;
    transform-origin: 50% 100%;
    animation: subir-onda 0.7s cubic-bezier(0.22, 1, 0.36, 1) both;
  }
}
@keyframes subir-onda {
  from { opacity: 0; transform: scaleY(0.4); }
  to { opacity: 1; transform: scaleY(1); }
}
</style>
