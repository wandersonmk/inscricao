<script setup lang="ts">
import type { ItemBarra } from './Barras.vue'

// "Respostas por pergunta" na aba Métricas (<PainelFormulariosPorPergunta
// :formulario-id :campos :inicio :fim />): para escolha, lista, várias
// escolhas, sim/não e escala, barras com o número e a % de cada opção; para
// texto e número, as respostas mais recentes (com link para a aba Respostas).
// Soma no navegador as respostas do período (até as 5.000 mais recentes).
const props = defineProps<{
  formularioId: string
  campos: CampoFormulario[]
  /** Período (ISO), o mesmo do resto do dashboard. */
  inicio: string
  fim: string
}>()

const supabase = useSupabase()
const rota = useRoute()

const LIMITE = 5000
const PAGINA = 1000
const COM_BARRAS: TipoCampo[] = ['escolha', 'lista', 'multipla', 'sim_nao', 'escala']
const COM_TEXTO: TipoCampo[] = ['texto', 'texto_longo', 'numero', 'data']

interface Linha {
  respostas: Record<string, unknown> | null
  criado_em: string
}
interface Resumo {
  campo: CampoFormulario
  respondidas: number
  itens: ItemBarra[]
  /** Escala e número. */
  media: number | null
  recentes: { chave: string, texto: string, em: string }[]
}

const linhas = ref<Linha[]>([])
const carregando = ref(true)
const erro = ref(false)
const cortado = ref(false)
let pedido = 0

async function carregar() {
  const meu = ++pedido
  carregando.value = true
  erro.value = false
  const todas: Linha[] = []
  for (let de = 0; de < LIMITE; de += PAGINA) {
    const { data, error } = await supabase
      .from('academy_formulario_respostas')
      .select('respostas, criado_em')
      .eq('formulario_id', props.formularioId)
      .gte('criado_em', props.inicio)
      .lte('criado_em', props.fim)
      .order('criado_em', { ascending: false })
      .range(de, de + PAGINA - 1)
    if (meu !== pedido) return
    if (error) {
      carregando.value = false
      erro.value = true
      return
    }
    const pagina = (data ?? []) as Linha[]
    todas.push(...pagina)
    if (pagina.length < PAGINA) break
  }
  linhas.value = todas
  cortado.value = todas.length >= LIMITE
  carregando.value = false
}
watch(() => [props.formularioId, props.inicio, props.fim], carregar)
onMounted(carregar)

function vazio(v: unknown) {
  return v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)
}
function simOuNao(v: unknown): boolean | null {
  if (v === true || v === 'true' || v === 'Sim' || v === 'sim') return true
  if (v === false || v === 'false' || v === 'Não' || v === 'nao' || v === 'não') return false
  return null
}
function decimal(n: number) {
  return n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
}

function resumir(campo: CampoFormulario): Resumo {
  const valores = linhas.value
    .map(l => ({ v: l.respostas?.[campo.id], em: l.criado_em }))
    .filter(x => !vazio(x.v))
  const resumo: Resumo = { campo, respondidas: valores.length, itens: [], media: null, recentes: [] }

  if (campo.tipo === 'escolha' || campo.tipo === 'lista' || campo.tipo === 'multipla') {
    // Ordem das opções do formulário; opção que saiu do formulário vem no fim.
    const contagem = new Map<string, number>((campo.opcoes ?? []).map(o => [o, 0]))
    for (const { v } of valores) {
      for (const opcao of Array.isArray(v) ? v : [v]) {
        const chave = String(opcao)
        contagem.set(chave, (contagem.get(chave) ?? 0) + 1)
      }
    }
    const atuais = new Set(campo.opcoes ?? [])
    resumo.itens = [...contagem].map(([opcao, total]) => ({
      chave: opcao,
      rotulo: atuais.has(opcao) ? opcao : `${opcao} (opção antiga)`,
      valor: total
    }))
  } else if (campo.tipo === 'sim_nao') {
    const respostas = valores.map(x => simOuNao(x.v))
    resumo.itens = [
      { chave: 'sim', rotulo: 'Sim', valor: respostas.filter(r => r === true).length },
      { chave: 'nao', rotulo: 'Não', valor: respostas.filter(r => r === false).length }
    ]
  } else if (campo.tipo === 'escala') {
    const min = campo.min ?? 0
    const max = Math.max(min + 1, campo.max ?? 10)
    const notas = valores.map(x => Number(x.v)).filter(n => Number.isFinite(n))
    resumo.media = notas.length ? notas.reduce((a, n) => a + n, 0) / notas.length : null
    resumo.itens = Array.from({ length: max - min + 1 }, (_, i) => {
      const n = min + i
      const extremo = n === min ? campo.rotuloMin : n === max ? campo.rotuloMax : ''
      return { chave: String(n), rotulo: extremo ? `${n} · ${extremo}` : String(n), valor: notas.filter(x => x === n).length }
    })
  } else {
    if (campo.tipo === 'numero') {
      const numeros = valores.map(x => Number(String(x.v).replace(',', '.'))).filter(n => Number.isFinite(n))
      resumo.media = numeros.length ? numeros.reduce((a, n) => a + n, 0) / numeros.length : null
    }
    resumo.recentes = valores.slice(0, 5).map((x, i) => ({ chave: `${i}-${x.em}`, texto: respostaEmTexto(campo, x.v), em: x.em }))
  }
  return resumo
}

const resumos = computed(() => props.campos
  .filter(c => COM_BARRAS.includes(c.tipo) || COM_TEXTO.includes(c.tipo))
  .map(resumir))

function subtitulo(r: Resumo) {
  const total = linhas.value.length
  const partes = [`${r.respondidas} de ${total} responderam`]
  if (r.campo.tipo === 'multipla') partes.push('podia marcar mais de uma')
  if (r.media !== null) partes.push(`média ${decimal(r.media)}`)
  return partes.join(' · ')
}

function icone(tipo: TipoCampo) {
  const i = TIPOS_CAMPO[tipo]?.icone ?? 'fa-question'
  return i.includes('fa-brands') ? i : `fa-solid ${i}`
}

const linkRespostas = computed(() => ({ query: { ...rota.query, aba: 'respostas' } }))
</script>

<template>
  <section v-if="resumos.length" class="space-y-3" aria-labelledby="por-pergunta-titulo">
    <div class="flex flex-wrap items-end justify-between gap-2">
      <div class="min-w-0">
        <h2 id="por-pergunta-titulo" class="text-[15px] font-medium">Respostas por pergunta</h2>
        <p class="mt-0.5 text-xs text-muted-foreground">
          No mesmo período, contando as respostas de cada pergunta.
          <template v-if="cortado">Com base nas {{ LIMITE.toLocaleString('pt-BR') }} respostas mais recentes.</template>
        </p>
      </div>
    </div>

    <div v-if="carregando" class="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
      <div v-for="n in Math.min(3, resumos.length)" :key="n" class="h-56 rounded-2xl bg-muted motion-safe:animate-pulse" />
    </div>
    <p v-else-if="erro" class="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
      Não carregou.
      <button type="button" class="underline underline-offset-2 hover:text-foreground" @click="carregar">Tentar de novo</button>
    </p>
    <p v-else-if="!linhas.length" class="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
      Nenhuma resposta no período.
    </p>

    <div v-else class="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
      <PainelCartao
        v-for="r in resumos"
        :key="r.campo.id"
        :titulo="r.campo.rotulo"
        :subtitulo="subtitulo(r)"
        :icone="icone(r.campo.tipo)"
        :title="r.campo.rotulo"
      >
        <!-- Opções e notas -->
        <PainelFormulariosBarras
          v-if="COM_BARRAS.includes(r.campo.tipo)"
          :itens="r.itens"
          :unidade="r.campo.tipo === 'multipla' ? ['pessoa', 'pessoas'] : ['resposta', 'respostas']"
          :total="r.respondidas"
          :limite="r.campo.tipo === 'escala' ? 11 : 8"
          vazio="Ninguém respondeu esta pergunta no período."
        />

        <!-- Texto: as mais recentes -->
        <template v-else>
          <p v-if="!r.recentes.length" class="py-6 text-center text-sm text-muted-foreground">Ninguém respondeu esta pergunta no período.</p>
          <ul v-else class="divide-y divide-border">
            <li v-for="item in r.recentes" :key="item.chave" class="py-2 first:pt-0">
              <p class="line-clamp-3 whitespace-pre-line text-sm">{{ item.texto }}</p>
              <p class="mt-0.5 text-[11px] text-muted-foreground">{{ formatarDataHora(item.em) }}</p>
            </li>
          </ul>
          <NuxtLink
            v-if="r.respondidas"
            :to="linkRespostas"
            class="mt-3 inline-flex items-center gap-1.5 self-start rounded-lg px-2 py-1 text-xs text-violet-700 transition-colors hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300 dark:hover:bg-violet-500/10"
          >
            Ver todas ({{ r.respondidas }})
            <i class="fa-solid fa-arrow-right text-[10px]" aria-hidden="true" />
          </NuxtLink>
        </template>
      </PainelCartao>
    </div>
  </section>
</template>
