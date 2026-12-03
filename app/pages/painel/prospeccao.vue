<script setup lang="ts">
// Prospecção: a equipe sobe planilhas de contatos (Excel ou CSV, sem repetir
// número) e liga ou chama cada um. Duas abas: "Contatos" (dashboard, busca,
// filtros por resultado, interesse, curso e quem ligou, lista com a marcação
// rápida do resultado) e "Follow-up" (quem tem data de retorno, pela cor do
// prazo). O contato abre num modal com o registro da ligação, a mensagem de
// WhatsApp (com IA), as anotações e o histórico. ?contato=<id> abre um
// contato (links do sininho); ?aba=follow-up abre o follow-up.
import type { AtendenteProspeccao, AtendimentoProspeccao, ContatoProspeccao, ResultadoProspeccao, ResumoProspeccao } from '#shared/types/prospeccao'
import type { NivelInteresse } from '#shared/types/formularios'
import { NIVEIS_INTERESSE, STATUS_LEAD } from '~/components/painel/formularios/Selo.vue'
import type { Registrado } from '~/composables/useProspeccao'

definePageMeta({ layout: 'painel', middleware: 'equipe' })
useHead({ title: 'Prospecção' })

const supabase = useSupabase()
const rota = useRoute()
const router = useRouter()
const { membro } = useEquipe()
const { registrar, desfazer } = useProspeccao()
const followUp = useFollowUp()

// ---- Abas (?aba=follow-up) -------------------------------------------------------------
type Aba = 'contatos' | 'follow-up'
const ABAS: { valor: Aba, titulo: string, icone: string }[] = [
  { valor: 'contatos', titulo: 'Contatos', icone: 'fa-address-book' },
  { valor: 'follow-up', titulo: 'Follow-up', icone: 'fa-bell' }
]
const abaDaUrl = (): Aba => (rota.query.aba === 'follow-up' ? 'follow-up' : 'contatos')
const aba = ref<Aba>(abaDaUrl())
/** Aba já aberta fica montada (escondida): não recarrega ao voltar. */
const abertas = ref(new Set<Aba>([aba.value]))
watch(aba, (nova) => {
  abertas.value.add(nova)
  if (abaDaUrl() !== nova) void router.replace({ query: { ...rota.query, aba: nova === 'contatos' ? undefined : nova } })
})
watch(() => rota.query.aba, () => { aba.value = abaDaUrl() })
/** Muda quando algum contato muda: a aba Follow-up recarrega. */
const versaoFollowUp = ref(0)

// ---- Cursos e quem liga --------------------------------------------------------------------
interface CursoOpcao { id: string, nome: string }
const cursos = ref<CursoOpcao[]>([])
const atendentes = ref<AtendenteProspeccao[]>([])
const atendentesAtivos = computed(() => atendentes.value.filter(a => a.ativo).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')))

async function carregarCursos() {
  const { data } = await supabase.from('academy_cursos').select('id, nome').order('ordem', { ascending: true }).order('nome', { ascending: true })
  cursos.value = (data ?? []) as CursoOpcao[]
}

async function carregarAtendentes() {
  const { data } = await supabase.from('academy_prospeccao_atendentes').select('id, nome, ativo, user_id').order('nome', { ascending: true })
  atendentes.value = (data ?? []) as AtendenteProspeccao[]
  escolherAtendentePadrao()
}

/** Quem está ligando agora (vale para a marcação rápida e vem marcado no contato). */
const atendenteAtual = ref('')
const chaveAtendente = computed(() => `academy-prospeccao-atendente:${membro.value?.id ?? 'painel'}`)

/** Escolha salva neste navegador; senão, a pessoa ligada ao login ("Sou eu"). */
function escolherAtendentePadrao() {
  const ativos = atendentesAtivos.value
  if (atendenteAtual.value && ativos.some(a => a.id === atendenteAtual.value)) return
  let salvo = ''
  try { salvo = localStorage.getItem(chaveAtendente.value) ?? '' } catch { /* sem armazenamento */ }
  atendenteAtual.value = ativos.find(a => a.id === salvo)?.id
    ?? ativos.find(a => a.user_id && a.user_id === membro.value?.id)?.id
    ?? ''
}

function trocarAtendente(id: string) {
  atendenteAtual.value = id
  try { localStorage.setItem(chaveAtendente.value, id) } catch { /* sem armazenamento */ }
}

const atendentesAberto = ref(false)
const opcoesAtendenteAtual = computed(() => atendentesAtivos.value.map(a => ({ valor: a.id, rotulo: a.nome })))

// ---- Números ------------------------------------------------------------------------------------
const resumo = ref<ResumoProspeccao[]>([])
const atendimentos = ref<AtendimentoProspeccao[]>([])
const carregandoNumeros = ref(true)
const erroNumeros = ref(false)

async function carregarNumeros() {
  erroNumeros.value = false
  const [r, a] = await Promise.all([
    supabase.from('academy_prospeccao_resumo').select('curso_id, atendente_id, status, ultimo_resultado, interesse, total'),
    supabase.from('academy_prospeccao_atendimentos').select('atendente_id, curso_id, registros, leads, fechamentos, hoje')
  ])
  carregandoNumeros.value = false
  if (r.error || a.error) {
    erroNumeros.value = true
    return
  }
  resumo.value = (r.data ?? []) as ResumoProspeccao[]
  atendimentos.value = (a.data ?? []) as AtendimentoProspeccao[]
}

// ---- Filtros --------------------------------------------------------------------------------------
const busca = ref('')
const filtroResultado = ref('')
const filtroInteresse = ref('')
const filtroCurso = ref('')
const filtroAtendente = ref('')
const filtroImportacao = ref<{ id: string, arquivo: string } | null>(null)
type Ordem = 'fila' | 'recentes' | 'nome'
const ordem = ref<Ordem>('fila')
function trocarOrdem(valor: string) {
  if (valor === 'fila' || valor === 'recentes' || valor === 'nome') ordem.value = valor
}

const OPCOES_RESULTADO = [
  { valor: 'novo', rotulo: 'A contatar' },
  ...LISTA_RESULTADOS.map(r => ({ valor: r, rotulo: RESULTADOS_PROSPECCAO[r].rotulo }))
]
const OPCOES_INTERESSE = [
  { valor: 'alto', rotulo: 'Altamente interessado' },
  { valor: 'medio', rotulo: NIVEIS_INTERESSE.medio.rotulo },
  { valor: 'baixo', rotulo: NIVEIS_INTERESSE.baixo.rotulo },
  { valor: 'sem', rotulo: 'Interesse não definido' }
]
const OPCOES_ORDEM = [
  { valor: 'fila', rotulo: 'Fila: quem não foi contatado primeiro' },
  { valor: 'recentes', rotulo: 'Últimos importados' },
  { valor: 'nome', rotulo: 'Nome (A a Z)' }
]
const opcoesCurso = computed(() => [{ valor: 'sem', rotulo: 'Sem curso definido' }, ...cursos.value.map(c => ({ valor: c.id, rotulo: c.nome }))])
const opcoesAtendente = computed(() => [
  { valor: 'sem', rotulo: 'Ninguém ainda' },
  ...[...atendentes.value].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(a => ({ valor: a.id, rotulo: a.ativo ? a.nome : `${a.nome} (inativo)` }))
])

const temFiltro = computed(() => !!(busca.value.trim() || filtroResultado.value || filtroInteresse.value || filtroCurso.value || filtroAtendente.value || filtroImportacao.value))

function limparFiltros() {
  busca.value = ''
  filtroResultado.value = ''
  filtroInteresse.value = ''
  filtroCurso.value = ''
  filtroAtendente.value = ''
  filtroImportacao.value = null
}

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/** Aplica busca e filtros na consulta da lista. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- serve para qualquer select do supabase-js
function comFiltros<Q>(base: Q): Q {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q = base as any
  const igualOuSem = (coluna: string, valor: string) => {
    if (valor === 'sem') q = q.is(coluna, null)
    else if (valor) q = q.eq(coluna, valor)
  }
  if (filtroResultado.value === 'novo') q = q.is('ultimo_resultado', null)
  else if (filtroResultado.value) q = q.eq('ultimo_resultado', filtroResultado.value)
  igualOuSem('interesse', filtroInteresse.value)
  igualOuSem('curso_id', filtroCurso.value)
  igualOuSem('atendente_id', filtroAtendente.value)
  if (filtroImportacao.value) q = q.eq('importacao_id', filtroImportacao.value.id)

  // Só números: procura no WhatsApp (sem o 55). Senão, no nome sem acento.
  const termo = busca.value.trim().replace(/\s+/g, ' ')
  let digitos = somenteDigitos(termo)
  if (digitos.length > 11 && digitos.startsWith('55')) digitos = digitos.slice(2)
  if (digitos.length >= 3 && /^[\d\s()+-]+$/.test(termo)) q = q.like('whatsapp', `%${digitos}%`)
  else if (termo) q = q.ilike('busca', `%${semAcento(termo).replace(/[%_]/g, '')}%`)
  return q as Q
}

// ---- Lista ------------------------------------------------------------------------------------------
const POR_PAGINA = 50
const contatos = ref<ContatoProspeccao[]>([])
const total = ref(0)
const carregando = ref(true)
const carregandoMais = ref(false)
const erro = ref('')

let pedido = 0
async function carregar(mais = false) {
  const meu = ++pedido
  erro.value = ''
  if (mais) carregandoMais.value = true
  else carregando.value = true
  const inicio = mais ? contatos.value.length : 0
  let q = comFiltros(supabase.from('academy_prospeccao_contatos').select(COLUNAS_CONTATO, { count: 'exact' }))
  if (ordem.value === 'fila') q = q.order('ultimo_contato_em', { ascending: true, nullsFirst: true }).order('criado_em', { ascending: true })
  else if (ordem.value === 'recentes') q = q.order('criado_em', { ascending: false })
  else q = q.order('nome', { ascending: true, nullsFirst: false })
  const { data, error, count } = await q.order('id', { ascending: true }).range(inicio, inicio + POR_PAGINA - 1)
  if (meu !== pedido) return
  carregando.value = false
  carregandoMais.value = false
  if (error) {
    erro.value = 'Não foi possível carregar os contatos. Tente de novo.'
    return
  }
  const novos = (data ?? []) as ContatoProspeccao[]
  if (mais) {
    const ja = new Set(contatos.value.map(c => c.id))
    contatos.value = [...contatos.value, ...novos.filter(c => !ja.has(c.id))]
  } else {
    contatos.value = novos
  }
  total.value = count ?? contatos.value.length
}

let espera: ReturnType<typeof setTimeout> | undefined
watch(busca, () => {
  clearTimeout(espera)
  espera = setTimeout(() => carregar(), 300)
})
watch([filtroResultado, filtroInteresse, filtroCurso, filtroAtendente, filtroImportacao, ordem], () => { void carregar() })
onBeforeUnmount(() => clearTimeout(espera))

/** Troca o contato na lista (depois de registrar, editar ou desfazer). */
function substituir(c: ContatoProspeccao) {
  const i = contatos.value.findIndex(x => x.id === c.id)
  if (i >= 0) contatos.value.splice(i, 1, c)
}

function mudouAlgo() {
  void carregarNumeros()
  versaoFollowUp.value++
}

const atualizando = ref(false)
async function atualizarTudo() {
  atualizando.value = true
  await Promise.all([carregar(), carregarNumeros(), carregarAtendentes(), followUp.atualizar()])
  versaoFollowUp.value++
  atualizando.value = false
}

// ---- Aviso (com "Desfazer") ------------------------------------------------------------------------------
const aviso = ref<{ texto: string, erro?: boolean, registrado?: Registrado } | null>(null)
let esperaAviso: ReturnType<typeof setTimeout> | undefined
function avisar(texto: string, opcoes: { erro?: boolean, registrado?: Registrado } = {}) {
  aviso.value = { texto, ...opcoes }
  clearTimeout(esperaAviso)
  esperaAviso = setTimeout(() => { aviso.value = null }, opcoes.registrado ? 9000 : 5000)
}
onBeforeUnmount(() => clearTimeout(esperaAviso))

const desfazendo = ref(false)
async function desfazerAviso() {
  const r = aviso.value?.registrado
  if (!r || desfazendo.value) return
  desfazendo.value = true
  try {
    substituir(await desfazer(r))
    avisar('Registro desfeito.')
    mudouAlgo()
    void followUp.atualizar()
  } catch {
    avisar('Não foi possível desfazer. Tente de novo.', { erro: true })
  } finally {
    desfazendo.value = false
  }
}

// ---- Marcação rápida -----------------------------------------------------------------------------------
const marcando = ref(new Set<string>())
const campoAtendente = ref<{ $el?: HTMLElement } | null>(null)

async function marcar(c: ContatoProspeccao, valor: string) {
  const m = MARCACOES_RAPIDAS.find(x => x.valor === valor)
  if (!m) return
  if (m.abrir) {
    abrirContato(c, m.resultado)
    return
  }
  if (atendentesAtivos.value.length && !atendenteAtual.value) {
    avisar('Escolha quem está ligando (no topo da página) antes de marcar.', { erro: true })
    campoAtendente.value?.$el?.querySelector('select')?.focus()
    return
  }
  marcando.value = new Set(marcando.value).add(c.id)
  try {
    const dados = registroDoContato(c, m.resultado, atendenteAtual.value || null)
    if (m.interesse) dados.interesse = m.interesse
    const r = await registrar(c, dados)
    substituir(r.contato)
    avisar(`${nomeDoContato(c).split(' ')[0]}: ${m.rotulo}.`, { registrado: r })
    mudouAlgo()
    void followUp.atualizar()
  } catch {
    avisar('Não foi possível marcar agora. Tente de novo.', { erro: true })
  } finally {
    const resto = new Set(marcando.value)
    resto.delete(c.id)
    marcando.value = resto
  }
}

function aoEscolherMarcacao(c: ContatoProspeccao, e: Event) {
  const campo = e.target as HTMLSelectElement
  const valor = campo.value
  campo.value = ''
  void marcar(c, valor)
}

// ---- Contato aberto -------------------------------------------------------------------------------------
const contatoAberto = ref<ContatoProspeccao | null>(null)
const resultadoInicial = ref<ResultadoProspeccao | null>(null)
const modalContato = computed({
  get: () => contatoAberto.value !== null,
  set: (a) => { if (!a) contatoAberto.value = null }
})

function abrirContato(c: ContatoProspeccao, resultado: ResultadoProspeccao | null = null) {
  resultadoInicial.value = resultado
  contatoAberto.value = c
}

function aoRegistrar(r: Registrado) {
  substituir(r.contato)
  contatoAberto.value = r.contato
  mudouAlgo()
}
function aoAtualizar(c: ContatoProspeccao) {
  substituir(c)
  contatoAberto.value = c
  mudouAlgo()
}
function aoApagar(id: string) {
  const antes = contatos.value.length
  contatos.value = contatos.value.filter(c => c.id !== id)
  if (contatos.value.length < antes) total.value = Math.max(0, total.value - 1)
  avisar('Contato excluído.')
  mudouAlgo()
}

/** ?contato=<id> (sininho): abre o contato e tira o parâmetro do endereço. */
async function abrirPelaUrl() {
  const id = typeof rota.query.contato === 'string' ? rota.query.contato : ''
  if (!id) return
  void router.replace({ query: { ...rota.query, contato: undefined } })
  const daLista = contatos.value.find(c => c.id === id)
  if (daLista) {
    abrirContato(daLista)
    return
  }
  const { data } = await supabase.from('academy_prospeccao_contatos').select(COLUNAS_CONTATO).eq('id', id).maybeSingle()
  if (data) abrirContato(data as ContatoProspeccao)
  else avisar('Esse contato não existe mais.', { erro: true })
}
watch(() => rota.query.contato, () => { void abrirPelaUrl() })

// ---- Importar ----------------------------------------------------------------------------------------------
const importarAberto = ref(false)
function aoImportar() {
  void carregar()
  mudouAlgo()
}
function verImportacao(id: string, arquivo: string) {
  aba.value = 'contatos'
  limparFiltros()
  filtroImportacao.value = { id, arquivo }
}

// ---- Abrir a página ------------------------------------------------------------------------------------------
onMounted(async () => {
  void carregarNumeros()
  void carregarCursos()
  await Promise.all([carregarAtendentes(), carregar()])
  await abrirPelaUrl()
})

// ---- Textos ------------------------------------------------------------------------------------------------
const nomeDoCurso = (id: string | null) => cursos.value.find(c => c.id === id)?.nome ?? null
const nomeDoAtendente = (id: string | null) => atendentes.value.find(a => a.id === id)?.nome ?? null

/** "Hoje, 13:45", "Ontem, 09:10" ou "02/12/2026, 13:45". */
function quando(iso: string): string {
  const completo = formatarDataHora(iso)
  const [dia, hora] = completo.split(', ')
  if (!hora) return completo
  const diaDe = (data: Date) => formatarDataHora(data.toISOString()).split(', ')[0]
  if (dia === diaDe(new Date())) return `Hoje, ${hora}`
  if (dia === diaDe(new Date(Date.now() - 86_400_000))) return `Ontem, ${hora}`
  return completo
}

const interesseDe = (n: NivelInteresse | null) => (n ? NIVEIS_INTERESSE[n] : null)
const SELECT_MARCAR = 'h-9 w-full cursor-pointer appearance-none rounded-lg border border-border bg-card pl-3 pr-8 text-sm text-foreground transition-colors hover:border-violet-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:cursor-wait disabled:opacity-60'
</script>

<template>
  <div class="space-y-5">
    <!-- Topo numa linha só: título, sininho e abas à esquerda; quem liga, atualizar e importar à direita -->
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border">
      <div class="flex min-w-0 items-center gap-3">
        <h1 class="text-xl font-semibold">Prospecção</h1>
        <PainelProspeccaoSino alinhar="esquerda" />
        <div class="ml-1 flex gap-1" role="tablist" aria-label="Prospecção">
          <button
            v-for="a in ABAS"
            :id="`aba-${a.valor}`"
            :key="a.valor"
            type="button"
            role="tab"
            :aria-selected="aba === a.valor"
            :aria-controls="`painel-${a.valor}`"
            class="-mb-px inline-flex h-12 shrink-0 items-center gap-2 border-b-2 px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            :class="aba === a.valor ? 'border-violet-600 text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'"
            @click="aba = a.valor"
          >
            <i class="fa-solid text-[12px]" :class="a.icone" aria-hidden="true" />
            {{ a.titulo }}
            <span
              v-if="a.valor === 'follow-up' && followUp.total.value"
              class="rounded-full bg-red-600 px-1.5 text-[11px] leading-[1.125rem] text-white tabular-nums"
              :title="textoContatosParaLigar(followUp.total.value)"
            >{{ contadorCurto(followUp.total.value) }}<span class="sr-only"> ({{ textoContatosParaLigar(followUp.total.value) }})</span></span>
          </button>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2 pb-2">
        <label for="quem-esta-ligando" class="sr-only">Quem está ligando</label>
        <AppSelect
          id="quem-esta-ligando"
          ref="campoAtendente"
          class="w-52"
          title="Quem está ligando"
          :model-value="atendenteAtual"
          :opcoes="opcoesAtendenteAtual"
          :placeholder="opcoesAtendenteAtual.length ? 'Quem está ligando?' : 'Ninguém cadastrado'"
          @update:model-value="trocarAtendente"
        />
        <button
          type="button"
          class="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Cadastrar e gerenciar quem liga"
          title="Quem liga: cadastrar e gerenciar"
          @click="atendentesAberto = true"
        >
          <i class="fa-solid fa-user-gear text-sm" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          :disabled="atualizando"
          aria-label="Atualizar"
          title="Atualizar"
          @click="atualizarTudo"
        >
          <i class="fa-solid fa-rotate-right text-sm" :class="{ 'motion-safe:animate-spin': atualizando }" aria-hidden="true" />
        </button>
        <AppButton class="h-11" @click="importarAberto = true">
          <i class="fa-solid fa-file-import text-xs" aria-hidden="true" /> Importar planilha
        </AppButton>
      </div>
    </div>

    <!-- Follow-up -->
    <div v-if="abertas.has('follow-up')" v-show="aba === 'follow-up'" id="painel-follow-up" role="tabpanel" aria-labelledby="aba-follow-up">
      <PainelProspeccaoFollowUp :cursos="cursos" :atendentes="atendentes" :versao="versaoFollowUp" @abrir="abrirContato" />
    </div>

    <!-- Contatos -->
    <div v-show="aba === 'contatos'" id="painel-contatos" role="tabpanel" aria-labelledby="aba-contatos" class="space-y-5">
      <PainelProspeccaoNumeros
        :resumo="resumo"
        :atendimentos="atendimentos"
        :cursos="cursos"
        :atendentes="atendentes"
        :curso="filtroCurso"
        :atendente="filtroAtendente"
        :carregando="carregandoNumeros"
        :erro="erroNumeros"
        @tentar-de-novo="carregarNumeros"
        @curso="filtroCurso = $event"
        @atendente="filtroAtendente = $event"
      />

      <!-- Busca e filtros -->
      <div class="cartao-painel space-y-3 p-3">
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-[minmax(0,1.4fr)_repeat(5,minmax(0,1fr))]">
          <div class="relative sm:col-span-2 lg:col-span-3 2xl:col-span-1">
            <i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" />
            <input
              v-model="busca"
              type="search"
              placeholder="Buscar por nome ou telefone"
              aria-label="Buscar por nome ou telefone"
              class="h-11 w-full rounded-lg border border-border bg-secondary pl-9 pr-3 text-sm placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            >
          </div>
          <div>
            <label for="filtro-resultado" class="sr-only">Resultado</label>
            <AppSelect id="filtro-resultado" v-model="filtroResultado" :opcoes="OPCOES_RESULTADO" placeholder="Todos os resultados" permitir-vazio />
          </div>
          <div>
            <label for="filtro-interesse" class="sr-only">Interesse</label>
            <AppSelect id="filtro-interesse" v-model="filtroInteresse" :opcoes="OPCOES_INTERESSE" placeholder="Todo interesse" permitir-vazio />
          </div>
          <div>
            <label for="filtro-curso" class="sr-only">Curso de interesse</label>
            <AppSelect id="filtro-curso" v-model="filtroCurso" :opcoes="opcoesCurso" placeholder="Todos os cursos" permitir-vazio />
          </div>
          <div>
            <label for="filtro-atendente" class="sr-only">Quem fez o último contato</label>
            <AppSelect id="filtro-atendente" v-model="filtroAtendente" :opcoes="opcoesAtendente" placeholder="Qualquer pessoa (último contato)" permitir-vazio />
          </div>
          <div>
            <label for="filtro-ordem" class="sr-only">Ordem da lista</label>
            <AppSelect id="filtro-ordem" :model-value="ordem" :opcoes="OPCOES_ORDEM" @update:model-value="trocarOrdem" />
          </div>
        </div>
        <!-- Quantos contatos e, com filtro, o que está filtrando -->
        <div v-if="temFiltro || (!carregando && contatos.length)" class="flex flex-wrap items-center gap-2 px-1">
          <p v-if="!carregando && contatos.length" class="mr-auto text-sm text-muted-foreground">
            <span class="tabular-nums text-foreground">{{ total.toLocaleString('pt-BR') }}</span> {{ total === 1 ? 'contato' : 'contatos' }}{{ temFiltro ? ' com esses filtros' : '' }}
          </p>
          <span v-if="filtroImportacao" class="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 py-0.5 pl-2.5 pr-1 text-xs text-violet-800 dark:text-violet-200">
            <i class="fa-solid fa-file-excel text-[10px]" aria-hidden="true" /> Da importação: {{ filtroImportacao.arquivo }}
            <button type="button" class="flex h-6 w-6 items-center justify-center rounded-full hover:bg-violet-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500" aria-label="Tirar o filtro da importação" @click="filtroImportacao = null">
              <i class="fa-solid fa-xmark text-[10px]" aria-hidden="true" />
            </button>
          </span>
          <AppButton v-if="temFiltro" variant="ghost" size="sm" @click="limparFiltros">
            <i class="fa-solid fa-xmark text-xs" aria-hidden="true" /> Limpar filtros
          </AppButton>
        </div>
      </div>

      <p v-if="erro" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
        {{ erro }}
        <button type="button" class="ml-2 underline" @click="carregar()">Tentar de novo</button>
      </p>

      <!-- Carregando -->
      <div v-if="carregando" class="cartao-painel divide-y divide-border overflow-hidden">
        <div v-for="i in 6" :key="i" class="flex items-center gap-3 px-4 py-3.5">
          <div class="h-10 w-10 shrink-0 rounded-full bg-muted motion-safe:animate-pulse" />
          <div class="flex-1 space-y-2">
            <div class="h-3 w-1/3 rounded bg-muted motion-safe:animate-pulse" />
            <div class="h-3 w-1/4 rounded bg-muted motion-safe:animate-pulse" />
          </div>
        </div>
      </div>

      <!-- Vazio -->
      <div v-else-if="!contatos.length && !erro" class="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
        <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-violet-600 dark:text-violet-300">
          <i class="fa-solid fa-bullseye text-xl" aria-hidden="true" />
        </span>
        <template v-if="temFiltro">
          <p class="mx-auto mt-4 max-w-md text-sm text-muted-foreground">Nenhum contato com esses filtros.</p>
        </template>
        <template v-else>
          <h2 class="mt-4 text-[15px] font-medium">Suba a primeira lista</h2>
          <p class="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Uma planilha do Excel ou .csv com o WhatsApp (ou telefone) de cada pessoa. Nome, e-mail, cidade, curso e observação entram se tiver.
          </p>
          <AppButton class="mt-5" @click="importarAberto = true">
            <i class="fa-solid fa-file-import text-xs" aria-hidden="true" /> Importar planilha
          </AppButton>
        </template>
      </div>

      <template v-else-if="contatos.length">

        <!-- Tabela (computador grande) -->
        <div class="cartao-painel hidden overflow-hidden xl:block">
          <table class="w-full text-left text-sm">
            <thead class="border-b border-border bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th class="px-4 py-3 font-normal">Contato</th>
                <th class="px-4 py-3 font-normal">Situação</th>
                <th class="px-4 py-3 font-normal">Curso e retorno</th>
                <th class="px-4 py-3 font-normal">Último contato</th>
                <th class="w-px px-4 py-3 font-normal"><span class="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr
                v-for="c in contatos"
                :key="c.id"
                class="group cursor-pointer transition-colors hover:bg-violet-50/60 dark:hover:bg-violet-500/[0.06]"
                @click="abrirContato(c)"
              >
                <td class="px-4 py-3">
                  <div class="flex items-center gap-3">
                    <PainelAvatar :nome="nomeDoContato(c)" />
                    <div class="min-w-0">
                      <button
                        type="button"
                        class="block max-w-[16rem] truncate text-left font-medium transition-colors group-hover:text-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:group-hover:text-violet-300"
                        :class="{ 'text-muted-foreground': !c.nome }"
                        :title="`Abrir ${nomeDoContato(c)}`"
                        @click.stop="abrirContato(c)"
                      >{{ nomeDoContato(c) }}</button>
                      <a
                        :href="linkWhatsApp(c.whatsapp)"
                        target="_blank"
                        rel="noopener"
                        class="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-green-700 dark:hover:text-green-400"
                        @click.stop
                      >
                        <i class="fa-brands fa-whatsapp text-[12px] text-green-600 dark:text-green-400" aria-hidden="true" />
                        {{ formatarTelefone(c.whatsapp) }}
                      </a>
                      <span v-if="c.cidade" class="ml-2 text-xs text-muted-foreground">· {{ c.cidade }}</span>
                    </div>
                  </div>
                </td>
                <td class="px-4 py-3">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px]" :class="STATUS_LEAD[c.status].classe">
                      <span class="h-1.5 w-1.5 rounded-full" :class="STATUS_LEAD[c.status].ponto" aria-hidden="true" />
                      {{ STATUS_LEAD[c.status].rotulo }}
                    </span>
                    <span v-if="c.ultimo_resultado" class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px]" :class="infoResultado(c.ultimo_resultado).classe">
                      <i class="fa-solid text-[10px]" :class="infoResultado(c.ultimo_resultado).icone" aria-hidden="true" />
                      {{ infoResultado(c.ultimo_resultado).rotulo }}
                    </span>
                    <span v-if="interesseDe(c.interesse)" class="inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px]" :class="interesseDe(c.interesse)!.classe">
                      <i class="fa-solid text-[10px]" :class="interesseDe(c.interesse)!.icone" aria-hidden="true" />
                      {{ interesseDe(c.interesse)!.curto }}
                    </span>
                  </div>
                </td>
                <td class="max-w-[15rem] px-4 py-3">
                  <span class="block truncate" :class="{ 'text-muted-foreground': !c.curso_id }">{{ nomeDoCurso(c.curso_id) || 'Sem curso' }}</span>
                  <span v-if="c.retorno_em && !foraDoFollowUp(c.status)" class="mt-1 block"><PainelProspeccaoPrazo :retorno="c.retorno_em" :so-mes="c.retorno_mes" data /></span>
                </td>
                <td class="whitespace-nowrap px-4 py-3">
                  <template v-if="c.ultimo_contato_em">
                    <span class="block">{{ quando(c.ultimo_contato_em) }}</span>
                    <span class="block text-xs text-muted-foreground">
                      {{ nomeDoAtendente(c.atendente_id) || '—' }} · {{ c.tentativas === 1 ? '1 contato' : `${c.tentativas} contatos` }}
                    </span>
                  </template>
                  <span v-else class="text-muted-foreground">Ainda não</span>
                </td>
                <td class="px-4 py-2" @click.stop>
                  <div class="flex items-center justify-end gap-1.5">
                    <div class="relative w-44">
                      <select
                        :class="SELECT_MARCAR"
                        :aria-label="`Marcar resultado de ${nomeDoContato(c)}`"
                        :disabled="marcando.has(c.id)"
                        value=""
                        @change="aoEscolherMarcacao(c, $event)"
                      >
                        <option value="" disabled selected>{{ marcando.has(c.id) ? 'Salvando...' : 'Marcar resultado' }}</option>
                        <option v-for="m in MARCACOES_RAPIDAS" :key="m.valor" :value="m.valor">{{ m.rotulo }}</option>
                      </select>
                      <i class="fa-solid fa-chevron-down pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground" aria-hidden="true" />
                    </div>
                    <AppButton variant="outline" size="sm" class="bg-card" @click="abrirContato(c)">
                      <i class="fa-regular fa-folder-open text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" /> Abrir
                    </AppButton>
                    <PainelBotaoWhatsApp :numero="c.whatsapp" :nome="nomeDoContato(c)" :texto="c.mensagem || undefined" :prospeccao="{ contatoId: c.id, atendenteId: atendenteAtual || null }" />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Cartões (celular e tablet) -->
        <div class="grid gap-3 md:grid-cols-2 xl:hidden">
          <div v-for="c in contatos" :key="c.id" class="cartao-painel p-4">
            <div class="flex items-center gap-3">
              <PainelAvatar :nome="nomeDoContato(c)" />
              <div class="min-w-0 flex-1">
                <button type="button" class="block max-w-full truncate text-left font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500" :class="{ 'text-muted-foreground': !c.nome }" @click="abrirContato(c)">
                  {{ nomeDoContato(c) }}
                </button>
                <a :href="linkWhatsApp(c.whatsapp)" target="_blank" rel="noopener" class="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-green-700 dark:hover:text-green-400">
                  <i class="fa-brands fa-whatsapp text-[12px] text-green-600 dark:text-green-400" aria-hidden="true" />
                  {{ formatarTelefone(c.whatsapp) }}
                </a>
              </div>
            </div>
            <div class="mt-3 flex flex-wrap items-center gap-1.5">
              <span class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px]" :class="STATUS_LEAD[c.status].classe">
                <span class="h-1.5 w-1.5 rounded-full" :class="STATUS_LEAD[c.status].ponto" aria-hidden="true" />
                {{ STATUS_LEAD[c.status].rotulo }}
              </span>
              <span v-if="c.ultimo_resultado" class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px]" :class="infoResultado(c.ultimo_resultado).classe">
                <i class="fa-solid text-[10px]" :class="infoResultado(c.ultimo_resultado).icone" aria-hidden="true" />
                {{ infoResultado(c.ultimo_resultado).rotulo }}
              </span>
              <span v-if="interesseDe(c.interesse)" class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]" :class="interesseDe(c.interesse)!.classe">
                <i class="fa-solid text-[10px]" :class="interesseDe(c.interesse)!.icone" aria-hidden="true" />
                {{ interesseDe(c.interesse)!.curto }}
              </span>
              <PainelProspeccaoPrazo v-if="c.retorno_em && !foraDoFollowUp(c.status)" :retorno="c.retorno_em" :so-mes="c.retorno_mes" />
            </div>
            <dl class="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl bg-muted/60 px-3 py-2.5 text-xs">
              <div class="min-w-0">
                <dt class="text-muted-foreground">Curso</dt>
                <dd class="mt-0.5 truncate text-foreground">{{ nomeDoCurso(c.curso_id) || 'Sem curso' }}</dd>
              </div>
              <div class="min-w-0">
                <dt class="text-muted-foreground">Último contato</dt>
                <dd class="mt-0.5 truncate text-foreground">
                  {{ c.ultimo_contato_em ? `${quando(c.ultimo_contato_em)}${nomeDoAtendente(c.atendente_id) ? ` · ${nomeDoAtendente(c.atendente_id)}` : ''}` : 'Ainda não' }}
                </dd>
              </div>
              <div v-if="c.retorno_em && !foraDoFollowUp(c.status)" class="col-span-2 min-w-0">
                <dt class="text-muted-foreground">Retorno</dt>
                <dd class="mt-0.5 text-foreground">{{ textoDoRetorno(c.retorno_em, c.retorno_mes) }}</dd>
              </div>
            </dl>
            <div class="mt-3 flex items-center gap-1.5">
              <div class="relative min-w-0 flex-1">
                <select
                  :class="[SELECT_MARCAR, 'h-11']"
                  :aria-label="`Marcar resultado de ${nomeDoContato(c)}`"
                  :disabled="marcando.has(c.id)"
                  value=""
                  @change="aoEscolherMarcacao(c, $event)"
                >
                  <option value="" disabled selected>{{ marcando.has(c.id) ? 'Salvando...' : 'Marcar resultado' }}</option>
                  <option v-for="m in MARCACOES_RAPIDAS" :key="m.valor" :value="m.valor">{{ m.rotulo }}</option>
                </select>
                <i class="fa-solid fa-chevron-down pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground" aria-hidden="true" />
              </div>
              <AppButton variant="outline" class="h-11" :aria-label="`Abrir ${nomeDoContato(c)}`" @click="abrirContato(c)">
                <i class="fa-regular fa-folder-open text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" /> Abrir
              </AppButton>
              <PainelBotaoWhatsApp :numero="c.whatsapp" :nome="nomeDoContato(c)" :texto="c.mensagem || undefined" :prospeccao="{ contatoId: c.id, atendenteId: atendenteAtual || null }" class="h-11 w-11" />
            </div>
          </div>
        </div>

        <div v-if="contatos.length < total" class="flex justify-center">
          <AppButton variant="outline" class="rounded-xl bg-card/80 shadow-sm" :loading="carregandoMais" @click="carregar(true)">
            Carregar mais ({{ (total - contatos.length).toLocaleString('pt-BR') }})
          </AppButton>
        </div>
      </template>
    </div>

    <!-- Aviso (com Desfazer) -->
    <Transition name="aviso">
      <div
        v-if="aviso"
        role="status"
        class="fixed bottom-4 left-1/2 z-40 flex w-[min(30rem,calc(100vw_-_1.5rem))] -translate-x-1/2 items-center gap-3 rounded-xl border px-4 py-3 text-sm shadow-xl"
        :class="aviso.erro
          ? 'border-red-500/40 bg-card text-red-700 dark:text-red-300'
          : 'border-emerald-500/30 bg-card text-foreground'"
      >
        <i class="fa-solid text-xs" :class="aviso.erro ? 'fa-triangle-exclamation' : 'fa-check text-emerald-600 dark:text-emerald-400'" aria-hidden="true" />
        <span class="min-w-0 flex-1">{{ aviso.texto }}</span>
        <button
          v-if="aviso.registrado"
          type="button"
          class="inline-flex h-9 items-center rounded-lg px-2.5 text-violet-700 transition-colors hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-60 dark:text-violet-300 dark:hover:bg-violet-500/10"
          :disabled="desfazendo"
          @click="desfazerAviso"
        >
          Desfazer
        </button>
        <button type="button" class="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500" aria-label="Fechar aviso" @click="aviso = null">
          <i class="fa-solid fa-xmark text-xs" aria-hidden="true" />
        </button>
      </div>
    </Transition>

    <PainelProspeccaoContato
      v-model="modalContato"
      :contato="contatoAberto"
      :cursos="cursos"
      :atendentes="atendentes"
      :atendente-atual="atendenteAtual || null"
      :resultado-inicial="resultadoInicial"
      @registrado="aoRegistrar"
      @atualizado="aoAtualizar"
      @apagado="aoApagar"
    />
    <PainelProspeccaoImportar v-model="importarAberto" :cursos="cursos" @importou="aoImportar" @ver="verImportacao" />
    <PainelProspeccaoAtendentes v-model="atendentesAberto" :atendentes="atendentes" @mudou="carregarAtendentes" />
  </div>
</template>

<style scoped>
.aviso-enter-active,
.aviso-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.aviso-enter-from,
.aviso-leave-to {
  opacity: 0;
  transform: translate(-50%, 8px);
}
@media (prefers-reduced-motion: reduce) {
  .aviso-enter-active,
  .aviso-leave-active {
    transition: none;
  }
}
</style>
