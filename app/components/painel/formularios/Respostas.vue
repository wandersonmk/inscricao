<script setup lang="ts">
import { LISTA_STATUS_LEAD, NIVEIS_INTERESSE, STATUS_LEAD } from './Selo.vue'
import type { Ficha, Relatorio, TipoExportacao } from '~/utils/relatorios'

// Aba "Respostas" do formulário: leads com WhatsApp, região, status e o
// interesse que a IA deu; ver todas as respostas de um lead, analisar com IA
// (em lotes, com progresso), exportar (PDF, imprimir, Excel e CSV, com os
// filtros da tela), a ficha de cada resposta em PDF e apagar.
const props = defineProps<{ formulario: Formulario }>()

type Linha = RespostaFormulario
const POR_PAGINA = 50

const supabase = useSupabase()
const { enviar } = useApiPainel()

const linhas = ref<Linha[]>([])
const total = ref(0)
const pendentes = ref(0)
const carregando = ref(true)
const carregandoMais = ref(false)
const erro = ref('')
const aviso = ref<{ ok: boolean, texto: string } | null>(null)

const busca = ref('')
const filtroStatus = ref('')
const filtroInteresse = ref('')
const ordem = ref<'recentes' | 'interesse'>('recentes')

const opcoesStatus = LISTA_STATUS_LEAD.map(s => ({ valor: s, rotulo: STATUS_LEAD[s].rotulo }))
const opcoesInteresse = (['alto', 'medio', 'baixo', 'sem_analise'] as const).map(n => ({ valor: n, rotulo: NIVEIS_INTERESSE[n].rotulo }))
const opcoesOrdem = [{ valor: 'recentes', rotulo: 'Mais recentes primeiro' }, { valor: 'interesse', rotulo: 'Maior interesse primeiro' }]
const temFiltro = computed(() => !!(busca.value.trim() || filtroStatus.value || filtroInteresse.value))

let tempoAviso: ReturnType<typeof setTimeout> | undefined
function avisar(ok: boolean, texto: string) {
  aviso.value = { ok, texto }
  clearTimeout(tempoAviso)
  tempoAviso = setTimeout(() => { aviso.value = null }, 6000)
}
onBeforeUnmount(() => clearTimeout(tempoAviso))

/** Aplica os filtros da tela numa consulta (lista, CSV). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- serve para qualquer consulta do supabase-js
function comFiltros<Q>(base: Q): Q {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q = (base as any).eq('formulario_id', props.formulario.id)
  if (filtroStatus.value) q = q.eq('status', filtroStatus.value)
  if (filtroInteresse.value === 'sem_analise') q = q.is('analise', null)
  else if (filtroInteresse.value) q = q.eq('analise->>interesse', filtroInteresse.value)
  const termo = busca.value.trim()
  const digitos = termo.replace(/\D/g, '')
  if (digitos.length >= 3 && /^[\d\s()+-]+$/.test(termo)) q = q.like('whatsapp', `%${digitos}%`)
  else if (termo) {
    const limpo = termo.replace(/[%_,().*"\\]/g, ' ').trim()
    if (limpo) q = q.or(`nome.ilike.*${limpo}*,cidade.ilike.*${limpo}*,email.ilike.*${limpo}*`)
  }
  return q as Q
}

function ordenar<Q>(base: Q): Q {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q = base as any
  if (ordem.value === 'interesse') q = q.order('analise->pontuacao', { ascending: false, nullsFirst: false })
  return q.order('criado_em', { ascending: false }) as Q
}

let pedido = 0
async function carregar(maisLinhas = false) {
  const meu = ++pedido
  erro.value = ''
  if (maisLinhas) carregandoMais.value = true
  else carregando.value = true
  const inicio = maisLinhas ? linhas.value.length : 0
  const { data, error, count } = await ordenar(comFiltros(
    supabase.from('academy_formulario_respostas').select('*', { count: 'exact' })
  )).range(inicio, inicio + POR_PAGINA - 1)
  if (meu !== pedido) return
  carregando.value = false
  carregandoMais.value = false
  if (error) {
    erro.value = 'Não foi possível carregar as respostas. Tente de novo.'
    return
  }
  linhas.value = maisLinhas ? [...linhas.value, ...(data as Linha[])] : (data as Linha[])
  total.value = count ?? linhas.value.length
}

async function contarPendentes() {
  const { count } = await supabase
    .from('academy_formulario_respostas')
    .select('id', { count: 'exact', head: true })
    .eq('formulario_id', props.formulario.id)
    .is('analise', null)
  pendentes.value = count ?? 0
}

let espera: ReturnType<typeof setTimeout> | undefined
watch(busca, () => {
  clearTimeout(espera)
  espera = setTimeout(() => carregar(), 300)
})
watch([filtroStatus, filtroInteresse, ordem], () => carregar())
onMounted(() => {
  carregar()
  contarPendentes()
})

function limparFiltros() {
  busca.value = ''
  filtroStatus.value = ''
  filtroInteresse.value = ''
}

// ---- Textos -----------------------------------------------------------------
const camposPorId = computed(() => new Map(props.formulario.campos.map(c => [c.id, c])))
function regiao(l: Linha) {
  return [l.cidade, l.uf].filter(Boolean).join(' - ') || (l.ddd ? `DDD ${l.ddd}` : '')
}
function dataEHora(iso: string) {
  const [data, hora] = formatarDataHora(iso).split(', ')
  return { data: data ?? '', hora: hora ?? '' }
}
function mensagemWhatsApp(l: Linha) {
  const primeiro = l.nome?.trim().split(/\s+/)[0]
  return [
    `Olá${primeiro ? `, ${primeiro}` : ''}! 👋`, '',
    'Aqui é da *Agzap Academy*.', '',
    'Vi que você respondeu o nosso formulário:',
    `📝 *${props.formulario.titulo}*`, '',
    'Posso te ajudar com alguma dúvida?'
  ].join('\n')
}

// ---- Status -------------------------------------------------------------------
async function mudarStatus(l: Linha, status: StatusLead) {
  const antes = l.status
  if (antes === status) return
  l.status = status
  const { error } = await supabase.from('academy_formulario_respostas').update({ status }).eq('id', l.id)
  if (error) {
    l.status = antes
    avisar(false, 'Não foi possível mudar o status. Tente de novo.')
  }
}

// ---- IA: analisar em lotes ----------------------------------------------------
const analisando = ref(false)
const progresso = ref<{ feitas: number, total: number } | null>(null)
let parar = false
function pararAnalise() {
  parar = true
}

async function analisarTodas() {
  if (analisando.value) return
  analisando.value = true
  parar = false
  let feitas = 0
  let restantes = pendentes.value
  progresso.value = { feitas: 0, total: Math.max(1, restantes) }
  try {
    while (true) {
      const r = await enviar<{ analisadas: number, restantes: number }>('/api/ia/analisar', { formulario: props.formulario.id })
      feitas += r.analisadas
      restantes = r.restantes
      progresso.value = { feitas, total: Math.max(1, feitas + restantes) }
      if (!(r.analisadas > 0 && r.restantes > 0) || parar) break
    }
    if (!feitas) avisar(!restantes, restantes ? 'A IA não conseguiu analisar agora. Tente de novo em instantes.' : 'Nenhuma resposta esperando análise.')
    else avisar(true, `${feitas} ${feitas === 1 ? 'resposta analisada' : 'respostas analisadas'}${restantes ? `. Faltam ${restantes}.` : '.'}`)
  } catch (e) {
    avisar(false, mensagemDoErro(e, 'Não foi possível analisar agora. Tente de novo.'))
  } finally {
    analisando.value = false
    progresso.value = null
    await Promise.all([carregar(), contarPendentes()])
  }
}

// ---- Ver um lead --------------------------------------------------------------
const detalhe = ref<Linha | null>(null)
const detalheAberto = computed({
  get: () => detalhe.value !== null,
  set: (v) => { if (!v && !reanalisando.value) detalhe.value = null }
})
const reanalisando = ref(false)

const respostasDoLead = computed(() => {
  const l = detalhe.value
  if (!l) return { doFormulario: [], outras: [] }
  const doFormulario = props.formulario.campos.map(c => ({ id: c.id, rotulo: c.rotulo, valor: respostaEmTexto(c, l.respostas[c.id]) }))
  const outras = Object.entries(l.respostas)
    .filter(([id]) => !camposPorId.value.has(id))
    .map(([id, valor]) => ({ id, rotulo: id.replace(/_/g, ' '), valor: Array.isArray(valor) ? valor.join(', ') : typeof valor === 'boolean' ? (valor ? 'Sim' : 'Não') : String(valor) }))
  return { doFormulario, outras }
})

const DISPOSITIVO: Record<string, string> = { celular: 'Celular', computador: 'Computador', tablet: 'Tablet' }

async function analisarDeNovo() {
  const l = detalhe.value
  if (!l) return
  reanalisando.value = true
  try {
    await enviar('/api/ia/analisar', { formulario: props.formulario.id, ids: [l.id] })
    const { data } = await supabase.from('academy_formulario_respostas').select('*').eq('id', l.id).maybeSingle()
    if (data) {
      const nova = data as Linha
      detalhe.value = nova
      linhas.value = linhas.value.map(x => (x.id === nova.id ? nova : x))
    }
    contarPendentes()
  } catch (e) {
    avisar(false, mensagemDoErro(e, 'Não foi possível analisar agora. Tente de novo.'))
  } finally {
    reanalisando.value = false
  }
}

// ---- Apagar -------------------------------------------------------------------
const apagar = ref<Linha | null>(null)
const apagando = ref(false)
const apagarAberto = computed({
  get: () => apagar.value !== null,
  set: (v) => { if (!v && !apagando.value) apagar.value = null }
})

function pedirApagar(l: Linha) {
  detalhe.value = null
  apagar.value = l
}

async function confirmarApagar() {
  const l = apagar.value
  if (!l) return
  apagando.value = true
  const { error } = await supabase.from('academy_formulario_respostas').delete().eq('id', l.id)
  apagando.value = false
  if (error) {
    avisar(false, 'Não foi possível apagar. Tente de novo.')
    return
  }
  apagar.value = null
  linhas.value = linhas.value.filter(x => x.id !== l.id)
  total.value = Math.max(0, total.value - 1)
  if (!l.analise) pendentes.value = Math.max(0, pendentes.value - 1)
  avisar(true, 'Resposta apagada.')
}

// ---- Exportar (PDF, imprimir, Excel e CSV) ----------------------------------------
/** Todas as respostas com os filtros e a ordem da tela (em lotes de 1.000). */
async function buscarTodas(): Promise<Linha[]> {
  const todas: Linha[] = []
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error } = await ordenar(comFiltros(
      supabase.from('academy_formulario_respostas').select('*')
    )).range(inicio, inicio + 999)
    if (error) throw error
    todas.push(...(data as Linha[]))
    if ((data as Linha[]).length < 1000) break
  }
  return todas
}

/** Perguntas do formulário que não são nome, WhatsApp e e-mail (já têm coluna própria). */
const perguntas = computed(() => props.formulario.campos.filter(c => !['nome', 'whatsapp', 'email'].includes(c.tipo)))

function interesseDe(l: Linha): string {
  return l.analise ? NIVEIS_INTERESSE[l.analise.interesse]?.curto ?? l.analise.interesse : ''
}

async function relatorioRespostas(tipo: TipoExportacao): Promise<Relatorio> {
  const todas = await buscarTodas()
  const contar = (nivel: string) => todas.filter(l => (nivel === 'sem_analise' ? !l.analise : l.analise?.interesse === nivel)).length
  const filtros = [
    filtroInteresse.value ? `Interesse: ${NIVEIS_INTERESSE[filtroInteresse.value as keyof typeof NIVEIS_INTERESSE]?.rotulo ?? filtroInteresse.value}` : '',
    filtroStatus.value ? `Status: ${STATUS_LEAD[filtroStatus.value as StatusLead]?.rotulo ?? filtroStatus.value}` : '',
    busca.value.trim() ? `Busca: "${busca.value.trim()}"` : ''
  ].filter(Boolean)
  const base = {
    arquivo: `respostas-${nomeDeArquivo(props.formulario.codigo)}-${hojeSaoPaulo()}`,
    titulo: 'Respostas do formulário',
    subtitulo: props.formulario.titulo,
    numeros: [
      { rotulo: 'Respostas', valor: String(todas.length) },
      { rotulo: 'Interesse alto', valor: String(contar('alto')), detalhe: 'pela análise da IA' },
      { rotulo: 'Interesse médio', valor: String(contar('medio')) },
      { rotulo: 'Sem análise', valor: String(contar('sem_analise')) }
    ],
    nota: [filtros.length ? filtros.join(' · ') : 'Todas as respostas', ordem.value === 'interesse' ? 'maior interesse primeiro' : 'mais recentes primeiro'].join(' · '),
    aba: 'Respostas'
  }
  if (tipo === 'pdf' || tipo === 'imprimir') {
    return {
      ...base,
      paisagem: true,
      colunas: ['Data', 'Nome', 'Contato', 'Região', 'Status', 'Interesse (IA)', 'Respostas'],
      pesos: [1.7, 2.5, 2.6, 1.9, 1.6, 1.6, 6],
      linhas: todas.map(l => [
        formatarDataHora(l.criado_em),
        l.nome || 'Sem nome',
        [l.whatsapp ? formatarTelefone(l.whatsapp) : '', l.email].filter(Boolean).join('\n') || '-',
        regiao(l) || '-',
        STATUS_LEAD[l.status]?.rotulo ?? l.status,
        [interesseDe(l), l.analise?.pontuacao !== undefined && l.analise?.pontuacao !== null ? `nota ${l.analise.pontuacao}` : ''].filter(Boolean).join(', ') || '-',
        perguntas.value.map(c => ({ rotulo: c.rotulo, texto: respostaEmTexto(c, l.respostas[c.id]) })).filter(r => r.texto).map(r => `${r.rotulo}: ${r.texto}`).join('\n')
      ])
    }
  }
  return {
    ...base,
    colunas: ['Data', 'Nome', 'WhatsApp', 'E-mail', 'Cidade', 'UF', 'Origem', 'Dispositivo', 'Status', 'Interesse (IA)', 'Nota (IA)', 'Temas (IA)', 'Resumo (IA)', 'Próximo passo (IA)', ...perguntas.value.map(c => c.rotulo)],
    linhas: todas.map(l => [
      formatarDataHora(l.criado_em),
      l.nome,
      l.whatsapp ? formatarTelefone(l.whatsapp) : '',
      l.email,
      l.cidade,
      l.uf,
      l.origem,
      l.dispositivo ? DISPOSITIVO[l.dispositivo] ?? l.dispositivo : '',
      STATUS_LEAD[l.status]?.rotulo ?? l.status,
      interesseDe(l),
      l.analise?.pontuacao ?? '',
      l.analise?.temas.join(', ') ?? '',
      l.analise?.resumo ?? '',
      l.analise?.proximo_passo ?? '',
      ...perguntas.value.map(c => respostaEmTexto(c, l.respostas[c.id]))
    ])
  }
}

function aoExportar(tipo: TipoExportacao, total: number) {
  if (tipo === 'excel' || tipo === 'csv') avisar(true, `Planilha com ${total} ${total === 1 ? 'resposta' : 'respostas'} baixada.`)
}

// ---- Ficha de uma resposta em PDF ------------------------------------------------------
const gerandoFicha = ref(false)

function fichaDe(l: Linha): Ficha {
  const r = respostasDoLead.value
  const analise = l.analise
  return {
    arquivo: `resposta-${nomeDeArquivo(l.nome || 'sem-nome', 30)}-${nomeDeArquivo(props.formulario.codigo, 30)}`,
    titulo: l.nome || 'Lead sem nome',
    subtitulo: `Formulário: ${props.formulario.titulo}`,
    detalhes: [
      [l.whatsapp ? `WhatsApp ${formatarTelefone(l.whatsapp)}` : '', l.email ?? ''].filter(Boolean).join(' · '),
      `Respondeu em ${formatarDataHora(l.criado_em)} · Status: ${STATUS_LEAD[l.status]?.rotulo ?? l.status}`
    ].filter(Boolean),
    secoes: [
      { titulo: 'Respostas', itens: r.doFormulario.map(x => ({ rotulo: x.rotulo, valor: x.valor || '-' })) },
      { titulo: 'Perguntas que já saíram do formulário', itens: r.outras.map(x => ({ rotulo: x.rotulo, valor: x.valor })) },
      {
        titulo: 'Análise da IA',
        itens: analise
          ? [
              { rotulo: 'Interesse', valor: `${NIVEIS_INTERESSE[analise.interesse]?.rotulo ?? analise.interesse}${analise.pontuacao !== null && analise.pontuacao !== undefined ? ` (nota ${analise.pontuacao})` : ''}` },
              ...(analise.temas.length ? [{ rotulo: 'Temas', valor: analise.temas.join(', ') }] : []),
              ...(analise.resumo ? [{ rotulo: 'Resumo', valor: analise.resumo }] : []),
              ...(analise.proximo_passo ? [{ rotulo: 'Próximo passo', valor: analise.proximo_passo }] : [])
            ]
          : [{ valor: 'Ainda não analisada pela IA.' }]
      },
      {
        titulo: 'De onde veio',
        itens: [
          { rotulo: 'Região', valor: regiao(l) || '-' },
          { rotulo: 'Origem', valor: l.origem || 'direto' },
          { rotulo: 'Dispositivo', valor: l.dispositivo ? DISPOSITIVO[l.dispositivo] ?? l.dispositivo : '-' }
        ]
      }
    ]
  }
}

async function baixarFicha(imprimir: boolean) {
  const l = detalhe.value
  if (!l || gerandoFicha.value) return
  const janela = imprimir ? abrirJanelaDeImpressao() : null
  gerandoFicha.value = true
  try {
    await exportarFicha(fichaDe(l), imprimir, janela)
  } catch {
    janela?.close()
    avisar(false, 'Não foi possível gerar o PDF agora. Tente de novo.')
  } finally {
    gerandoFicha.value = false
  }
}

defineExpose({ recarregar: () => Promise.all([carregar(), contarPendentes()]) })
</script>

<template>
  <div class="space-y-4">
    <!-- Resumo e ações -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span class="inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-2 text-xs font-medium tabular-nums text-white">{{ total }}</span>
        {{ total === 1 ? 'resposta' : 'respostas' }}{{ temFiltro ? ' com esses filtros' : '' }}
        <span v-if="pendentes" class="text-xs">· {{ pendentes }} sem análise</span>
      </p>
      <div class="flex flex-wrap items-center gap-2">
        <PainelExportar :montar="relatorioRespostas" :disabled="!total" @feito="aoExportar" />
        <AppButton
          size="sm"
          class="bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:brightness-110"
          :loading="analisando"
          :disabled="!pendentes"
          :title="pendentes ? 'A IA lê as respostas e dá o nível de interesse de cada lead' : 'Todas as respostas já foram analisadas'"
          @click="analisarTodas"
        >
          <i v-if="!analisando" class="fa-solid fa-wand-magic-sparkles text-xs" aria-hidden="true" />
          Analisar com IA{{ pendentes ? ` (${pendentes})` : '' }}
        </AppButton>
      </div>
    </div>

    <!-- Progresso da análise -->
    <div v-if="progresso" class="cartao-painel flex flex-wrap items-center gap-3 px-4 py-3" role="status">
      <i class="fa-solid fa-wand-magic-sparkles text-violet-600 motion-safe:animate-pulse dark:text-violet-300" aria-hidden="true" />
      <div class="min-w-[12rem] flex-1">
        <p class="text-sm">
          A IA está analisando:
          <span class="tabular-nums">{{ progresso.feitas }} de {{ progresso.total }}</span>
        </p>
        <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
          <div class="h-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 transition-[width] duration-500" :style="{ width: `${Math.max(4, (progresso.feitas / progresso.total) * 100)}%` }" />
        </div>
      </div>
      <AppButton variant="ghost" size="sm" @click="pararAnalise">Parar depois deste lote</AppButton>
    </div>

    <p
      v-if="aviso"
      class="flex items-start gap-2 rounded-xl px-4 py-2.5 text-sm"
      :class="aviso.ok ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200' : 'bg-rose-500/10 text-rose-800 dark:text-rose-200'"
      :role="aviso.ok ? 'status' : 'alert'"
    >
      <i class="fa-solid mt-0.5 text-xs" :class="aviso.ok ? 'fa-check' : 'fa-triangle-exclamation'" aria-hidden="true" />
      {{ aviso.texto }}
    </p>

    <!-- Busca e filtros -->
    <div class="cartao-painel grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]">
      <div class="relative sm:col-span-2 xl:col-span-1">
        <i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" />
        <input
          v-model="busca"
          type="search"
          placeholder="Buscar por nome, cidade, e-mail ou WhatsApp"
          aria-label="Buscar por nome, cidade, e-mail ou WhatsApp"
          class="h-11 w-full rounded-lg border border-border bg-secondary pl-9 pr-3 text-sm placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
        >
      </div>
      <AppSelect v-model="filtroInteresse" :opcoes="opcoesInteresse" placeholder="Todo interesse" permitir-vazio aria-label="Interesse" />
      <AppSelect v-model="filtroStatus" :opcoes="opcoesStatus" placeholder="Todos os status" permitir-vazio aria-label="Status" />
      <AppSelect v-model="ordem" :opcoes="opcoesOrdem" aria-label="Ordem" />
      <AppButton v-if="temFiltro" variant="ghost" class="h-11" @click="limparFiltros">
        <i class="fa-solid fa-xmark text-xs" aria-hidden="true" /> Limpar
      </AppButton>
    </div>

    <p v-if="erro" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
      {{ erro }}
      <button type="button" class="ml-2 underline" @click="carregar()">Tentar de novo</button>
    </p>

    <!-- Carregando -->
    <div v-if="carregando" class="cartao-painel divide-y divide-border overflow-hidden">
      <div v-for="n in 5" :key="n" class="flex items-center gap-3 px-4 py-3.5">
        <div class="h-10 w-10 shrink-0 rounded-full bg-muted motion-safe:animate-pulse" />
        <div class="flex-1 space-y-2">
          <div class="h-3 w-1/3 rounded bg-muted motion-safe:animate-pulse" />
          <div class="h-3 w-1/4 rounded bg-muted motion-safe:animate-pulse" />
        </div>
      </div>
    </div>

    <!-- Vazio -->
    <div v-else-if="!linhas.length && !erro" class="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-14 text-center">
      <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-violet-600 dark:text-violet-300">
        <i class="fa-regular fa-folder-open text-xl" aria-hidden="true" />
      </span>
      <p class="mt-4 text-sm text-muted-foreground">
        {{ temFiltro ? 'Nenhuma resposta com esses filtros.' : 'Nenhuma resposta ainda. Divulgue o link curto e elas aparecem aqui.' }}
      </p>
    </div>

    <template v-else-if="linhas.length">
      <!-- Tabela (computador grande) -->
      <div class="cartao-painel hidden overflow-hidden xl:block">
        <table class="w-full text-left text-sm">
          <thead class="border-b border-border bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
            <tr>
              <th scope="col" class="px-4 py-3 font-normal">Lead</th>
              <th scope="col" class="px-4 py-3 font-normal">Região</th>
              <th scope="col" class="px-4 py-3 font-normal">Interesse (IA)</th>
              <th scope="col" class="px-4 py-3 font-normal">Status</th>
              <th scope="col" class="px-4 py-3 font-normal">Data</th>
              <th scope="col" class="w-px px-4 py-3"><span class="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border">
            <tr
              v-for="l in linhas"
              :key="l.id"
              class="group cursor-pointer transition-colors hover:bg-violet-50/60 dark:hover:bg-violet-500/[0.06]"
              @click="detalhe = l"
            >
              <td class="px-4 py-3">
                <div class="flex items-center gap-3">
                  <PainelAvatar :nome="l.nome || '?'" />
                  <div class="min-w-0">
                    <button
                      type="button"
                      class="block max-w-[16rem] truncate text-left font-medium transition-colors group-hover:text-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:group-hover:text-violet-300"
                      :class="{ 'italic text-muted-foreground': !l.nome }"
                      @click.stop="detalhe = l"
                    >{{ l.nome || 'Sem nome' }}</button>
                    <p class="whitespace-nowrap text-xs text-muted-foreground">{{ l.whatsapp ? formatarTelefone(l.whatsapp) : (l.email || '—') }}</p>
                  </div>
                </div>
              </td>
              <td class="whitespace-nowrap px-4 py-3">
                <span v-if="regiao(l)" class="inline-flex items-center gap-1.5">
                  <i class="fa-solid fa-location-dot text-[11px] text-muted-foreground" aria-hidden="true" />{{ regiao(l) }}
                </span>
                <span v-else class="text-muted-foreground">—</span>
              </td>
              <td class="max-w-sm px-4 py-3">
                <PainelFormulariosSelo :analise="l.analise" resumo />
              </td>
              <td class="px-4 py-3" @click.stop>
                <div class="relative w-36">
                  <span class="pointer-events-none absolute left-2.5 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full" :class="STATUS_LEAD[l.status]?.ponto" aria-hidden="true" />
                  <select
                    :value="l.status"
                    :aria-label="`Status de ${l.nome || 'lead sem nome'}`"
                    class="h-8 w-full cursor-pointer appearance-none rounded-lg border border-border bg-secondary pl-6 pr-7 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                    @change="mudarStatus(l, ($event.target as HTMLSelectElement).value as StatusLead)"
                  >
                    <option v-for="s in opcoesStatus" :key="s.valor" :value="s.valor">{{ s.rotulo }}</option>
                  </select>
                  <i class="fa-solid fa-chevron-down pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] text-muted-foreground" aria-hidden="true" />
                </div>
              </td>
              <td class="whitespace-nowrap px-4 py-3">
                <span class="block">{{ dataEHora(l.criado_em).data }}</span>
                <span class="block text-xs text-muted-foreground">{{ dataEHora(l.criado_em).hora }}</span>
              </td>
              <td class="px-4 py-2" @click.stop>
                <div class="flex items-center gap-1.5">
                  <PainelBotaoWhatsApp v-if="l.whatsapp" :numero="l.whatsapp" :nome="l.nome || undefined" :texto="mensagemWhatsApp(l)" />
                  <button
                    type="button"
                    class="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-rose-500/10 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:text-rose-400"
                    :aria-label="`Apagar a resposta de ${l.nome || 'lead sem nome'}`"
                    title="Apagar resposta"
                    @click="pedirApagar(l)"
                  >
                    <i class="fa-regular fa-trash-can text-[13px]" aria-hidden="true" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Cartões (celular e tablet) -->
      <div class="grid gap-3 md:grid-cols-2 xl:hidden">
        <div v-for="l in linhas" :key="l.id" class="cartao-painel relative p-4">
          <button type="button" class="flex w-full items-center gap-3 pr-11 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500" @click="detalhe = l">
            <PainelAvatar :nome="l.nome || '?'" />
            <span class="min-w-0">
              <span class="block truncate font-medium" :class="{ 'italic text-muted-foreground': !l.nome }">{{ l.nome || 'Sem nome' }}</span>
              <span class="block truncate text-xs text-muted-foreground">
                {{ l.whatsapp ? formatarTelefone(l.whatsapp) : (l.email || '—') }}<template v-if="regiao(l)"> · {{ regiao(l) }}</template>
              </span>
            </span>
          </button>
          <PainelBotaoWhatsApp v-if="l.whatsapp" :numero="l.whatsapp" :nome="l.nome || undefined" :texto="mensagemWhatsApp(l)" class="absolute right-4 top-4" />
          <div class="mt-3 rounded-xl bg-muted/50 px-3 py-2">
            <PainelFormulariosSelo :analise="l.analise" resumo />
          </div>
          <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div class="relative w-36">
              <span class="pointer-events-none absolute left-2.5 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full" :class="STATUS_LEAD[l.status]?.ponto" aria-hidden="true" />
              <select
                :value="l.status"
                :aria-label="`Status de ${l.nome || 'lead sem nome'}`"
                class="h-9 w-full cursor-pointer appearance-none rounded-lg border border-border bg-secondary pl-6 pr-7 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                @change="mudarStatus(l, ($event.target as HTMLSelectElement).value as StatusLead)"
              >
                <option v-for="s in opcoesStatus" :key="s.valor" :value="s.valor">{{ s.rotulo }}</option>
              </select>
              <i class="fa-solid fa-chevron-down pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] text-muted-foreground" aria-hidden="true" />
            </div>
            <span class="text-xs text-muted-foreground">{{ formatarDataHora(l.criado_em) }}</span>
          </div>
        </div>
      </div>

      <div v-if="linhas.length < total" class="flex justify-center">
        <AppButton variant="outline" class="rounded-xl bg-card/80 shadow-sm" :loading="carregandoMais" @click="carregar(true)">
          Carregar mais ({{ total - linhas.length }})
        </AppButton>
      </div>
    </template>

    <!-- Um lead -->
    <AppModal v-model="detalheAberto" :titulo="detalhe?.nome || 'Lead sem nome'" largura="lg" :travado="reanalisando">
      <div v-if="detalhe" class="space-y-5 text-sm">
        <!-- Contato -->
        <div class="flex flex-wrap items-center gap-3">
          <PainelAvatar :nome="detalhe.nome || '?'" tamanho="lg" />
          <div class="min-w-0 flex-1">
            <p v-if="detalhe.whatsapp" class="tabular-nums">{{ formatarTelefone(detalhe.whatsapp) }}</p>
            <p v-if="detalhe.email" class="truncate text-muted-foreground">{{ detalhe.email }}</p>
            <p class="text-xs text-muted-foreground">Respondeu em {{ formatarDataHora(detalhe.criado_em) }}</p>
          </div>
          <div class="flex items-center gap-2">
            <div class="relative w-36">
              <span class="pointer-events-none absolute left-2.5 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full" :class="STATUS_LEAD[detalhe.status]?.ponto" aria-hidden="true" />
              <select
                :value="detalhe.status"
                aria-label="Status do lead"
                class="h-9 w-full cursor-pointer appearance-none rounded-lg border border-border bg-secondary pl-6 pr-7 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                @change="mudarStatus(detalhe, ($event.target as HTMLSelectElement).value as StatusLead)"
              >
                <option v-for="s in opcoesStatus" :key="s.valor" :value="s.valor">{{ s.rotulo }}</option>
              </select>
              <i class="fa-solid fa-chevron-down pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] text-muted-foreground" aria-hidden="true" />
            </div>
            <PainelBotaoWhatsApp v-if="detalhe.whatsapp" :numero="detalhe.whatsapp" :nome="detalhe.nome || undefined" :texto="mensagemWhatsApp(detalhe)" rotulo="Conversar" />
          </div>
        </div>

        <!-- Análise da IA -->
        <section class="rounded-xl border border-violet-500/20 bg-gradient-to-br from-violet-500/[0.06] to-fuchsia-500/[0.04] p-4" aria-label="Análise da IA">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
              <i class="fa-solid fa-wand-magic-sparkles text-violet-600 dark:text-violet-300" aria-hidden="true" />
              Análise da IA
            </p>
            <AppButton variant="ghost" size="sm" class="!h-8 text-xs" :loading="reanalisando" @click="analisarDeNovo">
              <i v-if="!reanalisando" class="fa-solid fa-rotate text-[10px]" aria-hidden="true" />
              {{ detalhe.analise ? 'Analisar de novo' : 'Analisar agora' }}
            </AppButton>
          </div>
          <template v-if="detalhe.analise">
            <div class="mt-2 flex flex-wrap items-center gap-2">
              <PainelFormulariosSelo :analise="detalhe.analise" />
              <span v-for="t in detalhe.analise.temas" :key="t" class="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">{{ t }}</span>
            </div>
            <p v-if="detalhe.analise.resumo" class="mt-3">{{ detalhe.analise.resumo }}</p>
            <p v-if="detalhe.analise.proximo_passo" class="mt-2 flex items-start gap-2 text-muted-foreground">
              <i class="fa-solid fa-arrow-right mt-1 text-[10px] text-violet-600 dark:text-violet-300" aria-hidden="true" />
              <span><span class="text-foreground">Próximo passo:</span> {{ detalhe.analise.proximo_passo }}</span>
            </p>
            <p v-if="detalhe.analisada_em" class="mt-2 text-xs text-muted-foreground">Analisada em {{ formatarDataHora(detalhe.analisada_em) }}</p>
          </template>
          <p v-else class="mt-2 text-muted-foreground">Ainda não analisada. A IA lê as respostas e diz o nível de interesse, os temas e o próximo passo.</p>
        </section>

        <!-- Respostas -->
        <section aria-labelledby="titulo-respostas-lead">
          <h3 id="titulo-respostas-lead" class="text-xs uppercase tracking-wider text-muted-foreground">Respostas</h3>
          <dl class="mt-2 divide-y divide-border rounded-xl border border-border">
            <div v-for="r in respostasDoLead.doFormulario" :key="r.id" class="grid gap-1 px-3 py-2.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
              <dt class="text-muted-foreground">{{ r.rotulo }}</dt>
              <dd class="whitespace-pre-line break-words" :class="{ 'text-muted-foreground': !r.valor }">{{ r.valor || '—' }}</dd>
            </div>
          </dl>
          <template v-if="respostasDoLead.outras.length">
            <p class="mt-3 text-xs text-muted-foreground">Perguntas que já saíram do formulário:</p>
            <dl class="mt-1.5 divide-y divide-border rounded-xl border border-dashed border-border">
              <div v-for="r in respostasDoLead.outras" :key="r.id" class="grid gap-1 px-3 py-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
                <dt class="capitalize text-muted-foreground">{{ r.rotulo }}</dt>
                <dd class="whitespace-pre-line break-words">{{ r.valor }}</dd>
              </div>
            </dl>
          </template>
        </section>

        <!-- Visita -->
        <section aria-labelledby="titulo-visita-lead">
          <h3 id="titulo-visita-lead" class="text-xs uppercase tracking-wider text-muted-foreground">De onde veio</h3>
          <dl class="mt-2 grid gap-2 sm:grid-cols-3">
            <div class="rounded-lg bg-muted/50 px-3 py-2">
              <dt class="text-xs text-muted-foreground">Região</dt>
              <dd class="mt-0.5">{{ regiao(detalhe) || '—' }}<template v-if="detalhe.pais && detalhe.pais !== 'BR'"> ({{ detalhe.pais }})</template></dd>
            </div>
            <div class="rounded-lg bg-muted/50 px-3 py-2">
              <dt class="text-xs text-muted-foreground">Origem</dt>
              <dd class="mt-0.5">{{ detalhe.origem || 'direto' }}</dd>
            </div>
            <div class="rounded-lg bg-muted/50 px-3 py-2">
              <dt class="text-xs text-muted-foreground">Dispositivo</dt>
              <dd class="mt-0.5">{{ detalhe.dispositivo ? DISPOSITIVO[detalhe.dispositivo] ?? detalhe.dispositivo : '—' }}</dd>
            </div>
          </dl>
          <p v-if="detalhe.utm && Object.keys(detalhe.utm).length" class="mt-2 break-all text-xs text-muted-foreground">
            UTM: {{ Object.entries(detalhe.utm).map(([k, v]) => `${k.replace('utm_', '')}=${v}`).join(' · ') }}
          </p>
        </section>
      </div>
      <template #rodape>
        <AppButton v-if="detalhe" variant="ghost" class="mr-auto !text-red-600 hover:!bg-red-500/10 dark:!text-red-400" :disabled="reanalisando" @click="pedirApagar(detalhe)">
          <i class="fa-regular fa-trash-can text-xs" aria-hidden="true" /> Apagar resposta
        </AppButton>
        <AppButton variant="outline" :disabled="reanalisando" :loading="gerandoFicha" @click="baixarFicha(false)">
          <i v-if="!gerandoFicha" class="fa-regular fa-file-pdf text-xs text-rose-600 dark:text-rose-400" aria-hidden="true" /> Baixar PDF
        </AppButton>
        <AppButton variant="outline" :disabled="reanalisando || gerandoFicha" aria-label="Imprimir esta resposta" title="Imprimir" @click="baixarFicha(true)">
          <i class="fa-solid fa-print text-xs" aria-hidden="true" />
        </AppButton>
        <AppButton variant="outline" :disabled="reanalisando" @click="detalhe = null">Fechar</AppButton>
      </template>
    </AppModal>

    <!-- Confirmar apagar -->
    <AppModal v-model="apagarAberto" titulo="Apagar resposta" largura="sm" :travado="apagando">
      <div v-if="apagar" class="space-y-3 text-sm">
        <p>Apagar a resposta de <strong class="font-medium">{{ apagar.nome || 'lead sem nome' }}</strong> ({{ formatarDataHora(apagar.criado_em) }})?</p>
        <p class="text-muted-foreground">Some da lista e dos números do dashboard. Não dá para desfazer.</p>
      </div>
      <template #rodape>
        <AppButton variant="ghost" :disabled="apagando" @click="apagar = null">Cancelar</AppButton>
        <AppButton variant="destructive" :loading="apagando" @click="confirmarApagar">
          <i v-if="!apagando" class="fa-regular fa-trash-can" aria-hidden="true" />
          Apagar
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>
