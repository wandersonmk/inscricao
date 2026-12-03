<script setup lang="ts">
import type { ConversaAssistente, LeadAssistente } from '#shared/types/assistente'
import AssistenteMensagens from '~/components/painel/assistente/Mensagens.vue'
import type { Relatorio, TipoExportacao } from '~/utils/relatorios'

// Leads em duas abas. "Assistente do site": quem deixou nome e WhatsApp no
// "Tire suas dúvidas" (números no topo, busca sem acento, período, exportar
// em PDF, imprimir, Excel e CSV, ver
// as conversas da pessoa e apagar, que apaga também as conversas dela).
// "Palestras": as inscrições nas palestras (<PainelLeadsPalestras>).
definePageMeta({ layout: 'painel', middleware: 'equipe' })
useHead({ title: 'Leads' })

const supabase = useSupabase()
const rota = useRoute()
const router = useRouter()

// ---- Abas (a aba aberta fica no endereço: ?aba=palestras) ------------------------
type Aba = 'assistente' | 'palestras'
const ABAS: { valor: Aba, titulo: string, icone: string }[] = [
  { valor: 'assistente', titulo: 'Assistente do site', icone: 'fa-comments' },
  { valor: 'palestras', titulo: 'Palestras', icone: 'fa-microphone-lines' }
]

function abaDaUrl(): Aba {
  return rota.query.aba === 'palestras' ? 'palestras' : 'assistente'
}

const aba = ref<Aba>(abaDaUrl())
/** Abas já abertas ficam montadas (escondidas): não recarregam ao voltar. */
const abertas = ref(new Set<Aba>([aba.value]))

watch(aba, (nova) => {
  abertas.value.add(nova)
  if (nova === 'assistente') abrirAssistente()
  if (abaDaUrl() !== nova) void router.replace({ query: { ...rota.query, aba: nova === 'assistente' ? undefined : nova } })
})
watch(() => rota.query.aba, () => { aba.value = abaDaUrl() })
const POR_PAGINA = 50
const TABELA = 'academy_assistente_leads'
/** View com o total de conversas e mensagens de cada lead (RLS da equipe). */
const LISTA = 'academy_assistente_leads_painel'
const COLUNAS = 'id, visitante, nome, whatsapp, pagina, criado_em, atualizado_em, conversas, mensagens'

// Cursos do site, para os cartões nas respostas do assistente.
const { data: cursos, status: statusCursos } = useCursosPublicos()

// ---- Datas (horário de Brasília) ---------------------------------------------------
/** "AAAA-MM-DD" mais n dias. */
function somarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
/** Meia-noite do dia em Brasília (sem horário de verão desde 2019), em ISO. */
function meiaNoite(dia: string): string {
  return new Date(`${dia}T00:00:00-03:00`).toISOString()
}
/** "18/01/2027" -> "2027-01-18" (null se a data não existe). */
function diaDigitado(texto: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim())
  if (!m) return null
  const dia = `${m[3]}-${m[2]}-${m[1]}`
  const d = new Date(`${dia}T12:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === dia ? dia : null
}

// ---- Filtros -------------------------------------------------------------------------
const OPCOES_PERIODO = [
  { valor: 'hoje', rotulo: 'Hoje' },
  { valor: '7d', rotulo: 'Últimos 7 dias' },
  { valor: '30d', rotulo: 'Últimos 30 dias' },
  { valor: 'mes', rotulo: 'Este mês' },
  { valor: 'datas', rotulo: 'Escolher datas' }
]

const busca = ref('')
const periodo = ref('')
const de = ref('')
const ate = ref('')

const erroDe = computed(() => (periodo.value === 'datas' && de.value.trim() && !diaDigitado(de.value) ? 'Data inválida.' : ''))
const erroAte = computed(() => {
  if (periodo.value !== 'datas' || !ate.value.trim()) return ''
  const fim = diaDigitado(ate.value)
  if (!fim) return 'Data inválida.'
  const inicio = diaDigitado(de.value)
  return inicio && fim < inicio ? 'Antes da data inicial.' : ''
})

/** Começo e fim (exclusivo) do período escolhido, pela data em que o lead chegou. */
function intervalo(): { desde: string | null, ate: string | null } {
  const hoje = hojeSaoPaulo()
  switch (periodo.value) {
    case 'hoje': return { desde: meiaNoite(hoje), ate: null }
    case '7d': return { desde: meiaNoite(somarDias(hoje, -6)), ate: null }
    case '30d': return { desde: meiaNoite(somarDias(hoje, -29)), ate: null }
    case 'mes': return { desde: meiaNoite(`${hoje.slice(0, 8)}01`), ate: null }
    case 'datas': {
      const inicio = diaDigitado(de.value)
      const fim = diaDigitado(ate.value)
      return { desde: inicio ? meiaNoite(inicio) : null, ate: fim ? meiaNoite(somarDias(fim, 1)) : null }
    }
    default: return { desde: null, ate: null }
  }
}

const temFiltro = computed(() => !!(busca.value.trim() || periodo.value))

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/** Aplica a busca e o período numa consulta (lista e CSV). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- serve para qualquer select do supabase-js
function comFiltros<Q>(base: Q): Q {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q = base as any
  const { desde, ate: limite } = intervalo()
  if (desde) q = q.gte('criado_em', desde)
  if (limite) q = q.lt('criado_em', limite)

  // Só números (e espaços, parênteses, traço): procura no WhatsApp. Senão, no
  // nome sem acento (coluna "busca" do banco: nome sem acento + WhatsApp).
  const termo = busca.value.trim().replace(/\s+/g, ' ')
  const digitos = somenteDigitos(termo)
  if (digitos.length >= 3 && /^[\d\s()+-]+$/.test(termo)) q = q.like('whatsapp', `%${digitos}%`)
  else if (termo) q = q.ilike('busca', `%${semAcento(termo).replace(/[%_]/g, '')}%`)
  return q as Q
}

// ---- Lista ---------------------------------------------------------------------------
const leads = ref<LeadAssistente[]>([])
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

  const inicio = mais ? leads.value.length : 0
  const { data, error, count } = await comFiltros(supabase.from(LISTA).select(COLUNAS, { count: 'exact' }))
    .order('atualizado_em', { ascending: false })
    .range(inicio, inicio + POR_PAGINA - 1)
  if (meu !== pedido) return // chegou resposta de um filtro antigo

  carregando.value = false
  carregandoMais.value = false
  if (error) {
    erro.value = 'Não foi possível carregar os leads. Tente de novo.'
    return
  }
  const novos = (data ?? []) as LeadAssistente[]
  if (mais) {
    const ja = new Set(leads.value.map(l => l.id))
    leads.value = [...leads.value, ...novos.filter(l => !ja.has(l.id))]
  } else {
    leads.value = novos
  }
  total.value = count ?? leads.value.length
}

let espera: ReturnType<typeof setTimeout> | undefined
watch(busca, () => {
  clearTimeout(espera)
  espera = setTimeout(() => carregar(), 300)
})
watch([periodo, de, ate], () => {
  // Data pela metade: espera terminar de digitar.
  if (periodo.value === 'datas' && ((de.value.trim() && !diaDigitado(de.value)) || (ate.value.trim() && !diaDigitado(ate.value)))) return
  void carregar()
})

function limparFiltros() {
  busca.value = ''
  periodo.value = ''
  de.value = ''
  ate.value = ''
}

// ---- Números do topo -----------------------------------------------------------------
const numeros = ref<{ total: number, hoje: number, semana: number } | null>(null)
const carregandoNumeros = ref(true)
const erroNumeros = ref(false)

async function carregarNumeros() {
  carregandoNumeros.value = true
  erroNumeros.value = false
  const hoje = hojeSaoPaulo()
  const contar = (desde?: string) => {
    const q = supabase.from(TABELA).select('id', { count: 'exact', head: true })
    return desde ? q.gte('criado_em', desde) : q
  }
  const [t, h, s] = await Promise.all([contar(), contar(meiaNoite(hoje)), contar(meiaNoite(somarDias(hoje, -6)))])
  carregandoNumeros.value = false
  if (t.error || h.error || s.error) {
    erroNumeros.value = true
    return
  }
  numeros.value = { total: t.count ?? 0, hoje: h.count ?? 0, semana: s.count ?? 0 }
}

function atualizar() {
  void carregar()
  void carregarNumeros()
}

/** O assistente só carrega quando a aba dele abre (uma vez). */
let assistenteCarregado = false
function abrirAssistente() {
  if (assistenteCarregado) return
  assistenteCarregado = true
  atualizar()
}

onMounted(() => {
  if (aba.value === 'assistente') abrirAssistente()
})

// ---- Textos --------------------------------------------------------------------------
const PAGINAS: Record<string, string> = {
  '/': 'Página inicial',
  '/matricula': 'Matrícula',
  '/pre-matricula': 'Pré-matrícula'
}
function nomeDaPagina(pagina: string | null): string {
  if (!pagina) return 'Não informada'
  return PAGINAS[pagina] ?? pagina
}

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

/** Conversou de novo depois do primeiro contato (mais de 1 minuto depois). */
function voltou(lead: LeadAssistente): boolean {
  return new Date(lead.atualizado_em).getTime() - new Date(lead.criado_em).getTime() > 60_000
}

function textoMensagens(n: number) {
  return n === 1 ? '1 mensagem' : `${n} mensagens`
}
function textoConversas(n: number) {
  return n === 1 ? '1 conversa' : `${n} conversas`
}

// ---- Ver a conversa ------------------------------------------------------------------
const leadAberto = ref<LeadAssistente | null>(null)
const conversasDoLead = ref<ConversaAssistente[]>([])
const carregandoConversas = ref(false)
const erroConversas = ref('')
const conversaAberta = computed({
  get: () => leadAberto.value !== null,
  set: (aberto) => { if (!aberto) leadAberto.value = null }
})

async function verConversa(lead: LeadAssistente) {
  leadAberto.value = lead
  conversasDoLead.value = []
  erroConversas.value = ''
  carregandoConversas.value = true
  const { data, error } = await supabase
    .from('academy_assistente_conversas')
    .select('id, visitante, pagina, mensagens, perguntas, criado_em, atualizado_em')
    .eq('lead_id', lead.id)
    .order('criado_em', { ascending: true })
  if (leadAberto.value?.id !== lead.id) return
  carregandoConversas.value = false
  if (error) {
    erroConversas.value = 'Não foi possível carregar a conversa. Tente de novo.'
    return
  }
  conversasDoLead.value = ((data ?? []) as ConversaAssistente[]).map(c => ({ ...c, mensagens: limparMensagensAssistente(c.mensagens) }))
}

// ---- Apagar --------------------------------------------------------------------------
const apagar = ref<LeadAssistente | null>(null)
const apagando = ref(false)
const erroApagar = ref('')
const aviso = ref('')
const apagarAberto = computed({
  get: () => apagar.value !== null,
  set: (aberto) => { if (!aberto && !apagando.value) apagar.value = null }
})

function pedirApagar(lead: LeadAssistente) {
  erroApagar.value = ''
  aviso.value = ''
  apagar.value = lead
}

async function confirmarApagar() {
  const lead = apagar.value
  if (!lead) return
  apagando.value = true
  erroApagar.value = ''
  // As conversas da pessoa vão junto (o banco apaga em cascata).
  const { error, count } = await supabase.from(TABELA).delete({ count: 'exact' }).eq('id', lead.id)
  apagando.value = false
  if (error || !count) {
    erroApagar.value = 'Não foi possível apagar. Tente de novo.'
    return
  }
  apagar.value = null
  if (leadAberto.value?.id === lead.id) leadAberto.value = null
  leads.value = leads.value.filter(l => l.id !== lead.id)
  total.value = Math.max(0, total.value - 1)
  aviso.value = `Lead de ${lead.nome.split(' ')[0]} apagado.`
  setTimeout(() => { aviso.value = '' }, 4000)
  void carregarNumeros()
}

// ---- Exportar (PDF, imprimir, Excel e CSV) --------------------------------------------
/** Período escolhido, em texto (para o relatório). */
function textoPeriodo(): string {
  if (periodo.value === 'datas') {
    const inicio = diaDigitado(de.value)
    const fim = diaDigitado(ate.value)
    const br = (dia: string) => dia.split('-').reverse().join('/')
    if (inicio && fim) return `De ${br(inicio)} a ${br(fim)}`
    if (inicio) return `Desde ${br(inicio)}`
    if (fim) return `Até ${br(fim)}`
    return 'Todo o período'
  }
  return OPCOES_PERIODO.find(o => o.valor === periodo.value)?.rotulo ?? 'Todo o período'
}

async function relatorioLeads(tipo: TipoExportacao): Promise<Relatorio> {
  const todos: LeadAssistente[] = []
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error } = await comFiltros(supabase.from(LISTA).select(COLUNAS))
      .order('atualizado_em', { ascending: false })
      .range(inicio, inicio + 999)
    if (error) throw error
    todos.push(...((data ?? []) as LeadAssistente[]))
    if (!data || data.length < 1000) break
  }
  const termo = busca.value.trim()
  const n = numeros.value
  const base = {
    arquivo: `leads-assistente-${hojeSaoPaulo()}`,
    titulo: 'Leads do assistente do site',
    subtitulo: 'Quem deixou nome e WhatsApp no “Tire suas dúvidas”',
    numeros: n
      ? [
          { rotulo: 'Total de leads', valor: String(n.total) },
          { rotulo: 'Chegaram hoje', valor: String(n.hoje) },
          { rotulo: 'Últimos 7 dias', valor: String(n.semana) }
        ]
      : [],
    nota: [textoPeriodo(), termo ? `Busca: "${termo}"` : ''].filter(Boolean).join(' · '),
    aba: 'Leads do assistente'
  }
  if (tipo === 'pdf' || tipo === 'imprimir') {
    return {
      ...base,
      colunas: ['Nome', 'WhatsApp', 'Primeiro contato', 'Última conversa', 'Página de origem', 'Mensagens'],
      pesos: [3, 2.3, 2.2, 2.2, 2.8, 1.5],
      linhas: todos.map(l => [
        l.nome,
        formatarTelefone(l.whatsapp),
        formatarDataHora(l.criado_em),
        formatarDataHora(l.atualizado_em),
        nomeDaPagina(l.pagina),
        `${textoMensagens(l.mensagens)}\n${textoConversas(l.conversas)}`
      ])
    }
  }
  return {
    ...base,
    colunas: ['Nome', 'WhatsApp', 'Link do WhatsApp', 'Primeiro contato', 'Última conversa', 'Página de origem', 'Conversas', 'Mensagens'],
    linhas: todos.map(l => [
      l.nome,
      formatarTelefone(l.whatsapp),
      linkWhatsApp(l.whatsapp),
      formatarDataHora(l.criado_em),
      formatarDataHora(l.atualizado_em),
      nomeDaPagina(l.pagina),
      l.conversas,
      l.mensagens
    ])
  }
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold">Leads</h1>
        <p class="mt-1 text-sm text-muted-foreground">
          {{ aba === 'palestras'
            ? 'Quem se inscreveu nas palestras: quem concluiu (com ingresso) e quem começou e parou no meio.'
            : 'Quem deixou nome e WhatsApp no “Tire suas dúvidas” do site antes de conversar com o assistente.' }}
        </p>
      </div>
      <div v-show="aba === 'assistente'" class="flex items-center gap-2">
        <PainelExportar :montar="relatorioLeads" :disabled="carregando || !total" />
        <AppButton variant="outline" size="sm" class="bg-card/80" aria-label="Atualizar" title="Atualizar" :disabled="carregando" @click="atualizar">
          <i class="fa-solid fa-rotate-right text-xs" :class="{ 'motion-safe:animate-spin': carregando }" aria-hidden="true" />
        </AppButton>
      </div>
    </div>

    <div class="flex gap-1 overflow-x-auto border-b border-border" role="tablist" aria-label="Tipos de lead">
      <button
        v-for="a in ABAS"
        :id="`aba-${a.valor}`"
        :key="a.valor"
        type="button"
        role="tab"
        :aria-selected="aba === a.valor"
        :aria-controls="`painel-${a.valor}`"
        class="-mb-px inline-flex h-10 shrink-0 items-center gap-2 border-b-2 px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
        :class="aba === a.valor ? 'border-violet-600 text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'"
        @click="aba = a.valor"
      >
        <i class="fa-solid text-[12px]" :class="a.icone" aria-hidden="true" />
        {{ a.titulo }}
      </button>
    </div>

    <!-- Palestras -->
    <div v-if="abertas.has('palestras')" v-show="aba === 'palestras'" id="painel-palestras" role="tabpanel" aria-labelledby="aba-palestras">
      <PainelLeadsPalestras :estado-inicial="typeof rota.query.situacao === 'string' ? rota.query.situacao : undefined" />
    </div>

    <!-- Assistente do site -->
    <div v-show="aba === 'assistente'" id="painel-assistente" role="tabpanel" aria-labelledby="aba-assistente" class="space-y-5">
      <!-- Números -->
      <div class="grid gap-3 sm:grid-cols-3">
        <PainelKpi
          rotulo="Total de leads"
          icone="fa-address-book"
          tom="violeta"
          :valor="String(numeros?.total ?? 0)"
          detalhe="desde o começo"
          :carregando="carregandoNumeros"
          :erro="erroNumeros"
          @tentar-de-novo="carregarNumeros"
        />
        <PainelKpi
          rotulo="Hoje"
          icone="fa-sun"
          tom="ambar"
          :valor="String(numeros?.hoje ?? 0)"
          detalhe="contatos novos hoje"
          :carregando="carregandoNumeros"
          :erro="erroNumeros"
          @tentar-de-novo="carregarNumeros"
        />
        <PainelKpi
          rotulo="Últimos 7 dias"
          icone="fa-calendar-week"
          tom="esmeralda"
          :valor="String(numeros?.semana ?? 0)"
          detalhe="contando hoje"
          :carregando="carregandoNumeros"
          :erro="erroNumeros"
          @tentar-de-novo="carregarNumeros"
        />
      </div>

      <!-- Busca e período -->
      <div class="cartao-painel space-y-3 p-3">
        <div class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem] lg:grid-cols-[minmax(0,1fr)_16rem_auto]">
          <div class="relative">
            <i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" />
            <input
              v-model="busca"
              type="search"
              placeholder="Buscar por nome ou WhatsApp"
              aria-label="Buscar por nome ou WhatsApp"
              class="h-11 w-full rounded-lg border border-border bg-secondary pl-9 pr-3 text-sm placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            >
          </div>
          <AppSelect v-model="periodo" :opcoes="OPCOES_PERIODO" placeholder="Todo o período" permitir-vazio aria-label="Período" />
          <AppButton v-if="temFiltro" variant="ghost" class="h-11 sm:col-span-2 lg:col-span-1" @click="limparFiltros">
            <i class="fa-solid fa-xmark text-xs" aria-hidden="true" /> Limpar
          </AppButton>
        </div>
        <div v-if="periodo === 'datas'" class="grid gap-3 sm:grid-cols-2 lg:max-w-xl">
          <PainelDataPicker v-model="de" label="De" :erro="erroDe" />
          <PainelDataPicker v-model="ate" label="Até" :erro="erroAte" />
        </div>
      </div>

      <p v-if="erro" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
        {{ erro }}
        <button type="button" class="ml-2 underline" @click="carregar()">Tentar de novo</button>
      </p>
      <p v-if="aviso" role="status" class="rounded-xl bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-800 dark:text-emerald-200">
        <i class="fa-solid fa-check mr-1 text-xs" aria-hidden="true" /> {{ aviso }}
      </p>

      <!-- Carregando -->
      <div v-if="carregando" class="cartao-painel divide-y divide-border overflow-hidden">
        <div v-for="n in 6" :key="n" class="flex items-center gap-3 px-4 py-3.5">
          <div class="h-10 w-10 shrink-0 rounded-full bg-muted motion-safe:animate-pulse" />
          <div class="flex-1 space-y-2">
            <div class="h-3 w-1/3 rounded bg-muted motion-safe:animate-pulse" />
            <div class="h-3 w-1/4 rounded bg-muted motion-safe:animate-pulse" />
          </div>
        </div>
      </div>

      <!-- Vazio -->
      <div v-else-if="!leads.length && !erro" class="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
        <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-violet-600 dark:text-violet-300">
          <i class="fa-regular fa-address-book text-xl" aria-hidden="true" />
        </span>
        <p class="mx-auto mt-4 max-w-md text-sm text-muted-foreground">
          {{ temFiltro
            ? 'Nenhum lead com esses filtros.'
            : 'Nenhum lead ainda. Quando alguém abrir o “Tire suas dúvidas” no site e informar nome e WhatsApp, aparece aqui.' }}
        </p>
      </div>

      <template v-else-if="leads.length">
        <p class="-mb-2 text-sm text-muted-foreground">
          <span class="tabular-nums text-foreground">{{ total }}</span> {{ total === 1 ? 'lead' : 'leads' }}{{ temFiltro ? ' com esses filtros' : '' }}
        </p>

        <!-- Tabela (computador grande) -->
        <div class="cartao-painel hidden overflow-hidden xl:block">
          <table class="w-full text-left text-sm">
            <thead class="border-b border-border bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th class="px-4 py-3 font-normal">Nome</th>
                <th class="px-4 py-3 font-normal">WhatsApp</th>
                <th class="px-4 py-3 font-normal">Primeiro contato</th>
                <th class="px-4 py-3 font-normal">Página de origem</th>
                <th class="px-4 py-3 font-normal">Mensagens</th>
                <th class="w-px px-4 py-3"><span class="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr
                v-for="lead in leads"
                :key="lead.id"
                class="group cursor-pointer transition-colors hover:bg-violet-50/60 dark:hover:bg-violet-500/[0.06]"
                @click="verConversa(lead)"
              >
                <td class="px-4 py-3">
                  <div class="flex items-center gap-3">
                    <PainelAvatar :nome="lead.nome" />
                    <button
                      type="button"
                      class="min-w-0 truncate text-left font-medium transition-colors group-hover:text-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:group-hover:text-violet-300"
                      :title="`Ver a conversa de ${lead.nome}`"
                      @click.stop="verConversa(lead)"
                    >{{ lead.nome }}</button>
                  </div>
                </td>
                <td class="whitespace-nowrap px-4 py-3">
                  <a
                    :href="linkWhatsApp(lead.whatsapp)"
                    target="_blank"
                    rel="noopener"
                    class="inline-flex items-center gap-1.5 text-foreground underline-offset-2 hover:text-green-700 hover:underline dark:hover:text-green-400"
                    :title="`Chamar ${lead.nome.split(' ')[0]} no WhatsApp`"
                    @click.stop
                  >
                    <i class="fa-brands fa-whatsapp text-[13px] text-green-600 dark:text-green-400" aria-hidden="true" />
                    {{ formatarTelefone(lead.whatsapp) }}
                  </a>
                </td>
                <td class="whitespace-nowrap px-4 py-3">
                  <span class="block">{{ quando(lead.criado_em) }}</span>
                  <span v-if="voltou(lead)" class="block text-xs text-muted-foreground">Última conversa: {{ quando(lead.atualizado_em) }}</span>
                </td>
                <td class="max-w-[14rem] px-4 py-3">
                  <span class="block truncate" :title="lead.pagina ?? undefined">{{ nomeDaPagina(lead.pagina) }}</span>
                </td>
                <td class="whitespace-nowrap px-4 py-3">
                  <span class="block tabular-nums">{{ textoMensagens(lead.mensagens) }}</span>
                  <span class="block text-xs text-muted-foreground">{{ textoConversas(lead.conversas) }}</span>
                </td>
                <td class="px-4 py-2">
                  <div class="flex items-center justify-end gap-1.5">
                    <AppButton variant="outline" size="sm" class="min-w-[8.5rem] shrink-0 whitespace-nowrap bg-card px-3.5" @click.stop="verConversa(lead)">
                      <i class="fa-regular fa-comments text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" /> Ver conversa
                    </AppButton>
                    <button
                      type="button"
                      class="botao-lixeira"
                      :title="`Apagar o lead de ${lead.nome.split(' ')[0]}`"
                      :aria-label="`Apagar o lead de ${lead.nome}`"
                      @click.stop="pedirApagar(lead)"
                    >
                      <i class="fa-regular fa-trash-can text-[13px]" aria-hidden="true" />
                    </button>
                    <PainelBotaoWhatsApp :numero="lead.whatsapp" :nome="lead.nome" />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Cartões (celular e tablet) -->
        <div class="grid gap-3 md:grid-cols-2 xl:hidden">
          <div v-for="lead in leads" :key="lead.id" class="cartao-painel p-4">
            <div class="flex items-center gap-3">
              <PainelAvatar :nome="lead.nome" />
              <div class="min-w-0 flex-1">
                <p class="truncate font-medium">{{ lead.nome }}</p>
                <a
                  :href="linkWhatsApp(lead.whatsapp)"
                  target="_blank"
                  rel="noopener"
                  class="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-green-700 dark:hover:text-green-400"
                >
                  <i class="fa-brands fa-whatsapp text-[12px] text-green-600 dark:text-green-400" aria-hidden="true" />
                  {{ formatarTelefone(lead.whatsapp) }}
                </a>
              </div>
            </div>
            <dl class="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl bg-muted/60 px-3 py-2.5 text-xs">
              <div class="min-w-0">
                <dt class="text-muted-foreground">Primeiro contato</dt>
                <dd class="mt-0.5 text-foreground">{{ quando(lead.criado_em) }}</dd>
              </div>
              <div class="min-w-0">
                <dt class="text-muted-foreground">Mensagens</dt>
                <dd class="mt-0.5 text-foreground">{{ textoMensagens(lead.mensagens) }} · {{ textoConversas(lead.conversas) }}</dd>
              </div>
              <div class="col-span-2 min-w-0">
                <dt class="text-muted-foreground">Página de origem</dt>
                <dd class="mt-0.5 truncate text-foreground">{{ nomeDaPagina(lead.pagina) }}</dd>
              </div>
            </dl>
            <div class="mt-3 flex items-center gap-1.5">
              <AppButton variant="outline" size="sm" class="flex-1 whitespace-nowrap" @click="verConversa(lead)">
                <i class="fa-regular fa-comments text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" /> Ver conversa
              </AppButton>
              <button type="button" class="botao-lixeira" :aria-label="`Apagar o lead de ${lead.nome}`" @click="pedirApagar(lead)">
                <i class="fa-regular fa-trash-can text-[13px]" aria-hidden="true" />
              </button>
              <PainelBotaoWhatsApp :numero="lead.whatsapp" :nome="lead.nome" />
            </div>
          </div>
        </div>

        <div v-if="leads.length < total" class="flex justify-center">
          <AppButton variant="outline" class="rounded-xl bg-card/80 shadow-sm" :loading="carregandoMais" @click="carregar(true)">
            Carregar mais ({{ total - leads.length }})
          </AppButton>
        </div>
      </template>
    </div>

    <!-- Conversa do lead -->
    <AppModal v-model="conversaAberta" :titulo="leadAberto ? `Conversa com ${leadAberto.nome.split(' ')[0]}` : 'Conversa'" largura="lg">
      <div v-if="leadAberto" class="space-y-4">
        <div class="flex flex-wrap items-center gap-3 rounded-xl bg-muted/60 px-3 py-2.5">
          <PainelAvatar :nome="leadAberto.nome" tamanho="sm" />
          <div class="min-w-0 flex-1 text-sm">
            <p class="truncate">{{ leadAberto.nome }}</p>
            <p class="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
              <span>{{ formatarTelefone(leadAberto.whatsapp) }}</span>
              <span>Primeiro contato: {{ formatarDataHora(leadAberto.criado_em) }}</span>
              <span>Origem: {{ nomeDaPagina(leadAberto.pagina) }}</span>
            </p>
          </div>
        </div>

        <div v-if="carregandoConversas" class="space-y-3" aria-hidden="true">
          <div class="ml-auto h-10 w-2/3 rounded-2xl bg-muted motion-safe:animate-pulse" />
          <div class="h-20 w-3/4 rounded-2xl bg-muted motion-safe:animate-pulse" />
        </div>
        <p v-else-if="erroConversas" role="alert" class="text-sm text-red-600 dark:text-red-300">
          {{ erroConversas }}
          <button type="button" class="ml-2 underline" @click="verConversa(leadAberto!)">Tentar de novo</button>
        </p>
        <p v-else-if="!conversasDoLead.length" class="py-8 text-center text-sm text-muted-foreground">
          Deixou o contato, mas ainda não mandou nenhuma pergunta.
        </p>
        <template v-else>
          <section v-for="c in conversasDoLead" :key="c.id" class="space-y-3">
            <p class="flex items-center gap-2 text-[11px] text-muted-foreground">
              <span class="h-px flex-1 bg-border" aria-hidden="true" />
              {{ formatarDataHora(c.criado_em) }} · {{ nomeDaPagina(c.pagina) }}
              <span class="h-px flex-1 bg-border" aria-hidden="true" />
            </p>
            <AssistenteMensagens
              :mensagens="c.mensagens"
              :cursos="cursos ?? []"
              :carregando-cursos="statusCursos === 'pending'"
              :pessoa="primeiroNomeContato(leadAberto.nome) || 'Visitante'"
            />
          </section>
        </template>
      </div>
      <template #rodape>
        <AppButton variant="ghost" @click="conversaAberta = false">Fechar</AppButton>
        <PainelBotaoWhatsApp v-if="leadAberto" :numero="leadAberto.whatsapp" :nome="leadAberto.nome" rotulo="Chamar no WhatsApp" />
      </template>
    </AppModal>

    <!-- Confirmar apagar -->
    <AppModal v-model="apagarAberto" titulo="Apagar lead" largura="sm" :travado="apagando">
      <div v-if="apagar" class="space-y-3 text-sm">
        <p>
          Apagar o contato de <strong class="font-medium">{{ apagar.nome }}</strong> ({{ formatarTelefone(apagar.whatsapp) }})?
        </p>
        <p v-if="apagar.conversas" class="text-muted-foreground">
          {{ apagar.conversas === 1 ? 'A conversa dessa pessoa também é apagada.' : `As ${apagar.conversas} conversas dessa pessoa também são apagadas.` }}
        </p>
        <p class="text-muted-foreground">Não dá para desfazer.</p>
        <p v-if="erroApagar" role="alert" class="text-red-600 dark:text-red-300">{{ erroApagar }}</p>
      </div>
      <template #rodape>
        <AppButton variant="ghost" :disabled="apagando" @click="apagar = null">Cancelar</AppButton>
        <AppButton variant="destructive" :loading="apagando" @click="confirmarApagar">
          <i v-if="!apagando" class="fa-regular fa-trash-can" aria-hidden="true" /> Apagar
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
/* Lixeira discreta, vermelha ao passar o mouse (igual à de Inscrições). */
.botao-lixeira {
  @apply inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/50;
}
:global(.dark) .botao-lixeira:hover {
  @apply text-red-400;
}
</style>
