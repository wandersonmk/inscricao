<script setup lang="ts">
// E-mail marketing: captação e recuperação de leads por e-mail (Brevo).
// - Fluxos: os e-mails automáticos e quantas pessoas cada um alcança hoje.
// - Não concluídas: quem começou a inscrição e parou (academy_inscricoes_iniciadas).
// - Contatos: quantos e-mails a Academy já tem, por origem.
// A conta da Brevo é lida pelo servidor (GET /api/email/situacao).
import type { InscricaoIniciada, SituacaoEmail } from '#shared/types/email'
import { esperaPorExtenso, quandoSaiOPasso } from '~/utils/esperaEmail'
import PainelEmailTemposFluxo from '~/components/painel/email/TemposFluxo.vue'

definePageMeta({ layout: 'painel', middleware: 'equipe' })
useHead({ title: 'E-mail marketing' })

const supabase = useSupabase()
const { cabecalhos } = useApiPainel()

type Aba = 'fluxos' | 'campanhas' | 'listas' | 'nao-concluidas' | 'contatos'
const ABAS: { valor: Aba, titulo: string, icone: string }[] = [
  { valor: 'fluxos', titulo: 'Fluxos', icone: 'fa-diagram-project' },
  { valor: 'campanhas', titulo: 'Campanhas', icone: 'fa-paper-plane' },
  { valor: 'listas', titulo: 'Listas', icone: 'fa-rectangle-list' },
  { valor: 'nao-concluidas', titulo: 'Não concluídas', icone: 'fa-user-clock' },
  { valor: 'contatos', titulo: 'Contatos', icone: 'fa-address-book' }
]
const aba = ref<Aba>('fluxos')
// Campanhas e Listas só são montadas quando a aba é aberta pela primeira vez.
const abertas = ref(new Set<Aba>(['fluxos']))
watch(aba, a => { abertas.value = new Set([...abertas.value, a]) })
const telaCampanhas = ref<{ carregar: () => Promise<void> } | null>(null)

const HORA_MS = 60 * 60 * 1000
const DIA_MS = 24 * HORA_MS
const MINUTO_MS = 60 * 1000

/** Tempo de cada e-mail dos fluxos, em minutos (a equipe muda no cartão do fluxo). */
const tempos = ref<Record<'recuperacao' | 'boas_vindas' | 'pagamento_pendente', number[]>>({
  recuperacao: [60, 1440, 4320],
  boas_vindas: [0, 2880],
  pagamento_pendente: [1440, 4320]
})
async function carregarTempos() {
  const { data } = await supabase.from('academy_email_fluxo_passos').select('fluxo, passo, espera_minutos').order('passo')
  if (!data?.length) return
  const novo = { ...tempos.value }
  for (const chave of Object.keys(novo) as (keyof typeof novo)[]) {
    const lista = data.filter(l => l.fluxo === chave).map(l => Number(l.espera_minutos))
    if (lista.length) novo[chave] = lista
  }
  tempos.value = novo
}
function tempoDe(fluxo: keyof typeof tempos.value, passo: number): number {
  return tempos.value[fluxo][passo - 1] ?? 0
}
/** "1 hora, 1 dia e 3 dias" */
function temposEmLista(fluxo: keyof typeof tempos.value): string {
  const partes = tempos.value[fluxo].map(esperaPorExtenso)
  return partes.length > 1 ? `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}` : (partes[0] ?? '')
}

// ---- Brevo ------------------------------------------------------------------
const situacao = ref<SituacaoEmail | null>(null)
const erroSituacao = ref('')
async function carregarSituacao() {
  erroSituacao.value = ''
  try {
    situacao.value = await $fetch<SituacaoEmail>('/api/email/situacao', { headers: await cabecalhos() })
  } catch (erro) {
    erroSituacao.value = mensagemDoErro(erro, 'Não foi possível conferir a conta da Brevo agora.')
  }
}

const dominioOk = computed(() => situacao.value?.dominios.find(d => d.autenticado) ?? null)
/** Remetente ativo num domínio autenticado: é o que pode assinar os e-mails. */
const remetenteOk = computed(() => {
  const autenticados = (situacao.value?.dominios ?? []).filter(d => d.autenticado).map(d => d.nome.toLowerCase())
  return situacao.value?.remetentes.find(r => r.ativo && autenticados.includes(r.email.split('@')[1]?.toLowerCase() ?? '')) ?? null
})
const prontoParaEnviar = computed(() => !!situacao.value?.conectado && !situacao.value.erro && !!dominioOk.value && !!remetenteOk.value)

/** O que falta para ligar os e-mails, em ordem. */
const pendencias = computed(() => {
  const s = situacao.value
  if (!s) return []
  const itens: { feito: boolean, texto: string, ajuda: string }[] = [
    {
      feito: s.conectado && !s.erro,
      texto: 'Chave da Brevo no servidor',
      ajuda: s.erro ?? 'Na Brevo, crie uma chave em "SMTP e API" e guarde na Vercel com o nome NUXT_BREVO_API_KEY.'
    }
  ]
  if (s.conectado && !s.erro) {
    itens.push(
      {
        feito: !!dominioOk.value,
        texto: dominioOk.value ? `Domínio ${dominioOk.value.nome} autenticado` : 'Domínio de envio autenticado',
        ajuda: 'Na Brevo: Remetentes, domínios e IPs dedicados → Domínios.'
      },
      {
        feito: !!remetenteOk.value,
        texto: remetenteOk.value ? `Remetente ${remetenteOk.value.email}` : 'Remetente com o e-mail do domínio',
        ajuda: 'Na Brevo: Remetentes → Adicionar um remetente, com um e-mail do domínio autenticado.'
      }
    )
  }
  return itens
})

function porcento(parte: number, total: number): string {
  return total > 0 ? `${Math.round((parte / total) * 100)}%` : '0%'
}

// ---- Números do banco ---------------------------------------------------------
const numeros = ref<Record<'fila' | 'confirmadas' | 'pendentes' | 'emInscricoes' | 'emIniciadas' | 'emFormularios' | 'emProspeccao', number | null>>({
  fila: null, confirmadas: null, pendentes: null, emInscricoes: null, emIniciadas: null, emFormularios: null, emProspeccao: null
})

async function contar(tabela: string, filtrar: (q: any) => any): Promise<number | null> {
  const { count, error } = await filtrar(supabase.from(tabela).select('id', { count: 'exact', head: true }))
  return error ? null : (count ?? 0)
}

async function carregarNumeros() {
  await carregarTempos()
  const haUmaHora = new Date(Date.now() - tempoDe('recuperacao', 1) * MINUTO_MS).toISOString()
  const haUmDia = new Date(Date.now() - tempoDe('pagamento_pendente', 1) * MINUTO_MS).toISOString()
  const [fila, confirmadas, pendentes, emInscricoes, emIniciadas, emFormularios, emProspeccao] = await Promise.all([
    contar('academy_inscricoes_iniciadas', q => q.is('concluida_em', null).not('email', 'is', null).lt('atualizada_em', haUmaHora)),
    contar('academy_inscricoes', q => q.eq('status', 'pagamento_confirmado').not('email', 'is', null)),
    contar('academy_inscricoes', q => q.eq('tipo', 'matricula').eq('status', 'aguardando_pagamento').not('email', 'is', null).lt('criada_em', haUmDia)),
    contar('academy_inscricoes', q => q.not('email', 'is', null)),
    contar('academy_inscricoes_iniciadas', q => q.is('concluida_em', null).not('email', 'is', null)),
    contar('academy_formulario_respostas', q => q.not('email', 'is', null)),
    contar('academy_prospeccao_contatos', q => q.not('email', 'is', null))
  ])
  numeros.value = { fila, confirmadas, pendentes, emInscricoes, emIniciadas, emFormularios, emProspeccao }
}

function numero(n: number | null): string {
  return n === null ? '—' : n.toLocaleString('pt-BR')
}

// ---- Ligar e desligar os fluxos ----------------------------------------------
type Fluxo = 'recuperacao' | 'boas_vindas' | 'pagamento_pendente'
const ligados = ref<Record<Fluxo, boolean>>({ recuperacao: false, boas_vindas: false, pagamento_pendente: false })
const enviadosPorFluxo = ref<Record<Fluxo, number | null>>({ recuperacao: null, boas_vindas: null, pagamento_pendente: null })
const recuperadas = ref<number | null>(null)
/** Fluxo esperando a confirmação para ligar (abre a janela). */
const fluxoParaLigar = ref<Fluxo | null>(null)
const confirmarLigar = computed({
  get: () => fluxoParaLigar.value !== null,
  set: (aberto: boolean) => { if (!aberto) fluxoParaLigar.value = null }
})
const trocandoFluxo = ref<Fluxo | null>(null)
const erroFluxo = ref('')

async function carregarFluxo() {
  const contarEnviados = (fluxo: Fluxo) => contar('academy_email_envios', q => q.eq('fluxo', fluxo).eq('status', 'enviado'))
  const [{ data: fluxos }, r, b, pg, { data: envios }] = await Promise.all([
    supabase.from('academy_email_fluxos').select('fluxo, ligado'),
    contarEnviados('recuperacao'),
    contarEnviados('boas_vindas'),
    contarEnviados('pagamento_pendente'),
    supabase.from('academy_email_envios').select('rascunho_id')
      .eq('fluxo', 'recuperacao').eq('status', 'enviado').not('rascunho_id', 'is', null).limit(1000)
  ])
  const novo = { recuperacao: false, boas_vindas: false, pagamento_pendente: false }
  for (const f of fluxos ?? []) if (f.fluxo in novo) novo[f.fluxo as Fluxo] = f.ligado === true
  ligados.value = novo
  enviadosPorFluxo.value = { recuperacao: r, boas_vindas: b, pagamento_pendente: pg }
  // Recuperadas: receberam pelo menos um e-mail do fluxo e depois concluíram.
  const ids = [...new Set((envios ?? []).map(e => e.rascunho_id as string))]
  if (!ids.length) {
    recuperadas.value = 0
    return
  }
  const { count: concluidas, error } = await supabase.from('academy_inscricoes_iniciadas')
    .select('id', { count: 'exact', head: true }).in('id', ids).not('concluida_em', 'is', null)
  recuperadas.value = error ? null : (concluidas ?? 0)
}

function pedirTroca(fluxo: Fluxo) {
  erroFluxo.value = ''
  if (ligados.value[fluxo]) void trocarFluxo(fluxo, false)
  else fluxoParaLigar.value = fluxo
}

async function trocarFluxo(fluxo: Fluxo, ligar: boolean) {
  if (trocandoFluxo.value) return
  trocandoFluxo.value = fluxo
  erroFluxo.value = ''
  const { data, error } = await supabase.from('academy_email_fluxos')
    .update({ ligado: ligar, atualizado_em: new Date().toISOString() })
    .eq('fluxo', fluxo).select('ligado').maybeSingle()
  trocandoFluxo.value = null
  if (error || !data) {
    erroFluxo.value = 'Não foi possível alterar o fluxo agora. Tente de novo.'
    return
  }
  ligados.value = { ...ligados.value, [fluxo]: data.ligado === true }
  fluxoParaLigar.value = null
}

const FLUXOS = computed<{
  chave: Fluxo, titulo: string, icone: string, texto: string, nomes: string[]
  rotulo: string, total: number | null, detalhe: string, aoLigar: string
}[]>(() => [
  {
    chave: 'recuperacao',
    titulo: 'Inscrição não concluída',
    icone: 'fa-rotate-left',
    texto: 'Para quem deixou o e-mail na inscrição e parou no meio. Para sozinho quando a pessoa conclui ou paga.',
    nomes: ['Faltou pouco', 'Posso te ajudar?', 'Última mensagem'],
    rotulo: 'Na fila hoje',
    total: numeros.value.fila,
    detalhe: `começaram, deixaram e-mail e pararam há mais de ${esperaPorExtenso(tempoDe('recuperacao', 1))}`,
    aoLigar: `Quem começar a inscrição, deixar o e-mail e não terminar recebe até 3 e-mails: ${temposEmLista('recuperacao')} depois. Para sozinho quando a pessoa conclui a inscrição ou paga. Quem já está parado há pouco tempo recebe o primeiro em até 10 minutos.`
  },
  {
    chave: 'boas_vindas',
    titulo: 'Boas-vindas',
    icone: 'fa-hand-sparkles',
    texto: 'Sai quando o pagamento da matrícula é confirmado, com o dia, o horário e o local da turma.',
    nomes: ['Bem-vindo à Agzap Academy', 'Lembrete da sua turma'],
    rotulo: 'Alunos com e-mail',
    total: numeros.value.confirmadas,
    detalhe: 'matrículas confirmadas que informaram e-mail',
    aoLigar: `Quem tiver o pagamento confirmado recebe o e-mail de boas-vindas (${quandoSaiOPasso('boas_vindas', 1, tempoDe('boas_vindas', 1)).toLowerCase()}) e um lembrete ${esperaPorExtenso(tempoDe('boas_vindas', 2))} antes da primeira aula. Matrículas confirmadas há mais de 2 dias não recebem o de boas-vindas, só o lembrete.`
  },
  {
    chave: 'pagamento_pendente',
    titulo: 'Pagamento pendente',
    icone: 'fa-hourglass-half',
    texto: 'Para quem chegou ao pagamento e não pagou. Leva o link de pagamento (Pix ou cartão). Para sozinho quando a pessoa paga.',
    nomes: ['Falta só o pagamento', 'Seu link de pagamento'],
    rotulo: 'Na fila hoje',
    total: numeros.value.pendentes,
    detalhe: `aguardando pagamento há mais de ${esperaPorExtenso(tempoDe('pagamento_pendente', 1))}, com e-mail`,
    aoLigar: `Quem chegar ao pagamento e não pagar recebe o link de pagamento por e-mail ${temposEmLista('pagamento_pendente')} depois. Para sozinho na hora em que a pessoa paga. Quem está aguardando há muitos dias não entra.`
  }
])

// ---- Prévia e teste dos e-mails ------------------------------------------------
const previaAberta = ref(false)
const previa = ref<{ fluxo: Fluxo, passo: number, assunto: string, previa: string, html: string } | null>(null)
const carregandoPrevia = ref(false)
const erroPrevia = ref('')
const enviandoTeste = ref(false)
const avisoTeste = ref('')
/** Para onde vai o teste (em branco = e-mail do login). */
const emailTeste = ref('')
/** Todos os e-mails dos fluxos, para escolher qual testar. */
const opcoesEmailTeste = computed(() => FLUXOS.value.flatMap(f => f.nomes.map((nome, i) => ({
  valor: `${f.chave}:${i + 1}`, rotulo: `${f.titulo} · ${i + 1}. ${nome}`
}))))
const emailEscolhido = computed({
  get: () => previa.value ? `${previa.value.fluxo}:${previa.value.passo}` : '',
  set: (valor: string) => {
    const [fluxo, passo] = valor.split(':')
    if (fluxo && passo) void abrirPrevia(fluxo as Fluxo, Number(passo))
  }
})
const { enviar: enviarApi } = useApiPainel()

async function abrirPrevia(fluxo: Fluxo, passo: number) {
  previaAberta.value = true
  previa.value = null
  erroPrevia.value = ''
  avisoTeste.value = ''
  carregandoPrevia.value = true
  try {
    previa.value = await $fetch('/api/email/previa', { query: { fluxo, passo }, headers: await cabecalhos() })
  } catch (erro) {
    erroPrevia.value = mensagemDoErro(erro, 'Não foi possível abrir o e-mail agora.')
  } finally {
    carregandoPrevia.value = false
  }
}

async function enviarTeste() {
  if (!previa.value || enviandoTeste.value) return
  enviandoTeste.value = true
  erroPrevia.value = ''
  avisoTeste.value = ''
  try {
    const r = await enviarApi<{ enviado: boolean, para: string }>('/api/email/teste', { fluxo: previa.value.fluxo, passo: previa.value.passo, para: emailTeste.value.trim() })
    avisoTeste.value = `Teste enviado para ${r.para}. Confira a caixa de entrada (e o spam).`
  } catch (erro) {
    erroPrevia.value = mensagemDoErro(erro, 'Não foi possível enviar o teste agora.')
  } finally {
    enviandoTeste.value = false
  }
}

// ---- Não concluídas -------------------------------------------------------------
const iniciadas = ref<InscricaoIniciada[]>([])
const totalIniciadas = ref(0)
const carregandoIniciadas = ref(true)
const erroIniciadas = ref('')
const soComEmail = ref(false)
const LIMITE = 200

async function carregarIniciadas() {
  carregandoIniciadas.value = true
  erroIniciadas.value = ''
  let consulta = supabase
    .from('academy_inscricoes_iniciadas')
    .select('*', { count: 'exact' })
    .is('concluida_em', null)
    .order('atualizada_em', { ascending: false })
    .limit(LIMITE)
  if (soComEmail.value) consulta = consulta.not('email', 'is', null)
  const { data, error, count } = await consulta
  carregandoIniciadas.value = false
  if (error) {
    erroIniciadas.value = 'Não foi possível carregar a lista. Tente de novo.'
    return
  }
  iniciadas.value = (data ?? []) as InscricaoIniciada[]
  totalIniciadas.value = count ?? iniciadas.value.length
}
watch(soComEmail, () => { void carregarIniciadas() })

const ETAPAS: Record<string, string> = {
  curso: 'a escolha do curso', nome: 'o nome', whatsapp: 'o contato', cpf: 'o CPF', endereco: 'o endereço', revisao: 'a conferência'
}
function ondeParou(l: InscricaoIniciada): string {
  const etapa = l.etapa ? ETAPAS[l.etapa] : ''
  return etapa ? `Preencheu até ${etapa}` : 'Começou a preencher'
}

const agora = ref(Date.now())
function haQuanto(iso: string): string {
  const ms = Math.max(0, agora.value - new Date(iso).getTime())
  const min = Math.floor(ms / 60000)
  if (min < 1) return 'agora há pouco'
  if (min < 60) return `há ${min} min`
  const horas = Math.floor(min / 60)
  if (horas < 24) return `há ${horas} h`
  const dias = Math.floor(horas / 24)
  return dias === 1 ? 'há 1 dia' : `há ${dias} dias`
}
/** Menos de 1 hora: a pessoa ainda pode estar preenchendo. */
function preenchendo(l: InscricaoIniciada): boolean {
  return agora.value - new Date(l.atualizada_em).getTime() < HORA_MS
}

/** Mensagem pronta para chamar a pessoa de volta pelo WhatsApp. */
function mensagemDeVolta(l: InscricaoIniciada): string {
  const primeiro = l.nome.split(' ')[0] ?? ''
  const destino = l.tipo === 'matricula' ? '/matricula' : '/pre-matricula'
  const link = `${origemDoSite()}${destino}${l.tipo === 'matricula' && l.curso_id ? `?curso=${l.curso_id}` : ''}`
  const NL = '\n'
  return [
    `Olá, ${primeiro}! Aqui é da Agzap Academy. 👋`,
    '',
    l.curso_nome
      ? `Vi que você começou a inscrição no curso *${l.curso_nome}* e não chegou a concluir.`
      : 'Vi que você começou uma inscrição com a gente e não chegou a concluir.',
    '',
    'Ficou alguma dúvida? Posso te ajudar por aqui.',
    '',
    '*Para continuar:*',
    link
  ].join(NL)
}

// ---- Carregar ---------------------------------------------------------------------
const atualizando = ref(false)
async function atualizar() {
  if (atualizando.value) return
  atualizando.value = true
  agora.value = Date.now()
  await Promise.all([carregarSituacao(), carregarNumeros(), carregarIniciadas(), carregarFluxo()])
  atualizando.value = false
}
onMounted(() => { void atualizar() })
</script>

<template>
  <div class="space-y-5">
    <!-- Topo: título e abas à esquerda; atualizar à direita -->
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border">
      <div class="flex min-w-0 flex-wrap items-center gap-x-3">
        <h1 class="text-xl font-semibold">E-mail marketing</h1>
        <div class="ml-1 flex flex-wrap gap-1" role="tablist" aria-label="E-mail marketing">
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
              v-if="a.valor === 'nao-concluidas' && totalIniciadas > 0"
              class="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-violet-600/10 px-1.5 text-[11px] tabular-nums text-violet-700 dark:text-violet-200"
            >{{ totalIniciadas }}</span>
          </button>
        </div>
      </div>
      <AppButton variant="outline" size="sm" class="mb-1.5" :loading="atualizando" @click="atualizar">
        <i class="fa-solid fa-rotate text-xs" aria-hidden="true" /> Atualizar
      </AppButton>
    </div>

    <!-- ============================ Fluxos ============================ -->
    <div v-show="aba === 'fluxos'" id="painel-fluxos" role="tabpanel" aria-labelledby="aba-fluxos" class="space-y-5">
      <p v-if="erroSituacao" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
        {{ erroSituacao }}
        <button type="button" class="ml-2 underline" @click="carregarSituacao()">Tentar de novo</button>
      </p>

      <!-- Conta da Brevo: o que já está pronto e o que falta -->
      <section v-if="situacao" class="cartao-painel p-4 sm:p-5" aria-label="Conta da Brevo">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <h2 class="text-[15px]">Conta de envio (Brevo)</h2>
            <p class="mt-1 text-sm text-muted-foreground">
              <template v-if="prontoParaEnviar">Tudo certo para enviar por {{ remetenteOk?.email }}.</template>
              <template v-else>Os e-mails só saem depois que os itens abaixo estiverem prontos.</template>
            </p>
          </div>
          <span
            class="inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs"
            :class="prontoParaEnviar
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200'"
          >
            <i class="fa-solid text-[10px]" :class="prontoParaEnviar ? 'fa-check' : 'fa-triangle-exclamation'" aria-hidden="true" />
            {{ prontoParaEnviar ? 'Pronta' : 'Falta configurar' }}
          </span>
        </div>

        <ul class="mt-4 grid gap-2 lg:grid-cols-3">
          <li
            v-for="p in pendencias"
            :key="p.texto"
            class="flex items-start gap-2.5 rounded-xl border border-border bg-secondary/40 px-3 py-2.5 text-sm"
          >
            <i
              class="mt-0.5 text-sm"
              :class="p.feito ? 'fa-solid fa-circle-check text-emerald-600 dark:text-emerald-400' : 'fa-regular fa-circle text-amber-600 dark:text-amber-400'"
              aria-hidden="true"
            />
            <div class="min-w-0">
              <p class="break-words">{{ p.texto }}<span class="sr-only">{{ p.feito ? ' (pronto)' : ' (falta)' }}</span></p>
              <p v-if="!p.feito" class="mt-0.5 text-xs leading-snug text-muted-foreground">{{ p.ajuda }}</p>
            </div>
          </li>
        </ul>

        <p v-if="situacao.conta" class="mt-3 text-xs text-muted-foreground">
          <template v-if="situacao.conta.empresa">Conta: {{ situacao.conta.empresa }}</template>
          <template v-if="situacao.conta.plano"> · Plano: {{ situacao.conta.plano }}</template>
          <template v-if="situacao.conta.creditos !== null"> · Créditos de e-mail: {{ numero(situacao.conta.creditos) }}</template>
        </p>
      </section>
      <div v-else-if="!erroSituacao" class="cartao-painel h-28 motion-safe:animate-pulse" aria-hidden="true" />

      <!-- Envios dos últimos 30 dias (só com a Brevo ligada) -->
      <section v-if="situacao?.envios" aria-label="Envios dos últimos 30 dias">
        <h2 class="mb-2 text-sm text-muted-foreground">E-mails dos fluxos nos últimos 30 dias</h2>
        <dl class="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <div class="cartao-painel p-4">
            <dt class="text-xs text-muted-foreground">Enviados</dt>
            <dd class="mt-1 text-2xl tabular-nums">{{ numero(situacao.envios.enviados) }}</dd>
          </div>
          <div class="cartao-painel p-4">
            <dt class="text-xs text-muted-foreground">Entregues</dt>
            <dd class="mt-1 text-2xl tabular-nums">{{ numero(situacao.envios.entregues) }}</dd>
          </div>
          <div class="cartao-painel p-4">
            <dt class="text-xs text-muted-foreground">Abriram</dt>
            <dd class="mt-1 text-2xl tabular-nums">{{ porcento(situacao.envios.abertos, situacao.envios.entregues) }}</dd>
            <dd class="text-xs text-muted-foreground">{{ numero(situacao.envios.abertos) }} pessoas</dd>
          </div>
          <div class="cartao-painel p-4">
            <dt class="text-xs text-muted-foreground">Clicaram</dt>
            <dd class="mt-1 text-2xl tabular-nums">{{ porcento(situacao.envios.cliques, situacao.envios.entregues) }}</dd>
            <dd class="text-xs text-muted-foreground">{{ numero(situacao.envios.cliques) }} pessoas</dd>
          </div>
          <div class="cartao-painel p-4">
            <dt class="text-xs text-muted-foreground">Voltaram</dt>
            <dd class="mt-1 text-2xl tabular-nums">{{ numero(situacao.envios.devolvidos) }}</dd>
            <dd class="text-xs text-muted-foreground">e-mail errado ou caixa cheia</dd>
          </div>
          <div class="cartao-painel p-4">
            <dt class="text-xs text-muted-foreground">Saíram da lista</dt>
            <dd class="mt-1 text-2xl tabular-nums">{{ numero(situacao.envios.descadastros) }}</dd>
          </div>
        </dl>
      </section>

      <!-- Os três fluxos -->
      <section aria-label="Fluxos automáticos" class="space-y-3">
        <h2 class="text-sm text-muted-foreground">Fluxos automáticos</h2>
        <p v-if="erroFluxo && !confirmarLigar" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">{{ erroFluxo }}</p>
        <div class="grid gap-4 xl:grid-cols-3">
          <article v-for="f in FLUXOS" :key="f.titulo" class="cartao-painel flex flex-col gap-4 p-4 sm:p-5">
            <div class="flex items-start gap-3">
              <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-violet-600 dark:text-violet-300">
                <i class="fa-solid text-sm" :class="f.icone" aria-hidden="true" />
              </span>
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h3 class="text-[15px]">{{ f.titulo }}</h3>
                  <PainelChaveSituacao
                    :ligado="ligados[f.chave]"
                    rotulo-ligado="Ligado"
                    rotulo-desligado="Desligado"
                    :nome="`Fluxo ${f.titulo}`"
                    :carregando="trocandoFluxo === f.chave"
                    :desabilitado="(!ligados[f.chave] && !prontoParaEnviar) || (trocandoFluxo !== null && trocandoFluxo !== f.chave)"
                    :dica="ligados[f.chave] ? 'Desligue para parar os envios' : (prontoParaEnviar ? 'Ligue para começar a enviar' : 'Falta configurar a conta de envio')"
                    @trocar="pedirTroca(f.chave)"
                  />
                </div>
                <p class="mt-1 text-sm leading-snug text-muted-foreground">{{ f.texto }}</p>
              </div>
            </div>

            <ol class="space-y-1.5">
              <li v-for="(nomePasso, i) in f.nomes" :key="nomePasso">
                <button
                  type="button"
                  class="flex min-h-[44px] w-full items-center gap-2 rounded-lg bg-violet-500/[0.07] px-3 py-2 text-left text-[13px] text-violet-900 transition-colors hover:bg-violet-500/[0.14] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-100"
                  @click="abrirPrevia(f.chave, i + 1)"
                >
                  <span class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-600/15 text-[11px] tabular-nums">{{ i + 1 }}</span>
                  <span class="min-w-0 flex-1">{{ quandoSaiOPasso(f.chave, i + 1, tempoDe(f.chave, i + 1)) }} · "{{ nomePasso }}"</span>
                  <span class="inline-flex shrink-0 items-center gap-1 text-xs text-violet-700 dark:text-violet-200">
                    <i class="fa-regular fa-eye text-[11px]" aria-hidden="true" /> Ver e-mail
                  </span>
                </button>
              </li>
            </ol>

            <PainelEmailTemposFluxo :fluxo="f.chave" :nomes="f.nomes" @mudou="(m: number[]) => { tempos = { ...tempos, [f.chave]: m } }" />

            <div class="mt-auto border-t border-border pt-3">
              <p class="text-xs text-muted-foreground">{{ f.rotulo }}</p>
              <p class="mt-0.5 flex items-baseline gap-2">
                <span class="text-2xl tabular-nums">{{ numero(f.total) }}</span>
                <span class="text-xs leading-snug text-muted-foreground">{{ f.detalhe }}</span>
              </p>
              <p class="mt-2 text-xs text-muted-foreground">
                E-mails enviados: <span class="tabular-nums text-foreground">{{ numero(enviadosPorFluxo[f.chave]) }}</span>
                <template v-if="f.chave === 'recuperacao'"> · Inscrições recuperadas: <span class="tabular-nums text-foreground">{{ numero(recuperadas) }}</span></template>
              </p>
            </div>
          </article>
        </div>
        <p class="text-xs leading-relaxed text-muted-foreground">
          Os números mostram quantas pessoas cada fluxo alcança hoje. Com o fluxo ligado, os envios saem sozinhos a cada 10 minutos
          e param quando a pessoa conclui, paga ou pede para não receber. Toque em um passo para ver o e-mail e mandar um teste.
        </p>
      </section>
    </div>

    <!-- =========================== Campanhas =========================== -->
    <div v-if="abertas.has('campanhas')" v-show="aba === 'campanhas'" id="painel-campanhas" role="tabpanel" aria-labelledby="aba-campanhas">
      <PainelEmailCampanhas ref="telaCampanhas" :pronto="prontoParaEnviar" />
    </div>

    <!-- ============================ Listas ============================ -->
    <div v-if="abertas.has('listas')" v-show="aba === 'listas'" id="painel-listas" role="tabpanel" aria-labelledby="aba-listas">
      <PainelEmailListas @mudou="telaCampanhas?.carregar()" />
    </div>

    <!-- ======================== Não concluídas ======================== -->
    <div v-show="aba === 'nao-concluidas'" id="painel-nao-concluidas" role="tabpanel" aria-labelledby="aba-nao-concluidas" class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="text-sm text-muted-foreground">
          Quem começou a inscrição, deixou nome e WhatsApp e ainda não enviou. Some daqui sozinho quando a pessoa conclui.
        </p>
        <PainelInterruptor v-model="soComEmail" rotulo="Só quem deixou e-mail" />
      </div>

      <p v-if="erroIniciadas" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
        {{ erroIniciadas }}
        <button type="button" class="ml-2 underline" @click="carregarIniciadas()">Tentar de novo</button>
      </p>

      <div v-if="carregandoIniciadas" class="cartao-painel divide-y divide-border overflow-hidden">
        <div v-for="n in 5" :key="n" class="flex items-center gap-3 px-4 py-3.5">
          <div class="h-10 w-10 shrink-0 rounded-full bg-muted motion-safe:animate-pulse" />
          <div class="flex-1 space-y-2">
            <div class="h-3 w-1/3 rounded bg-muted motion-safe:animate-pulse" />
            <div class="h-3 w-1/4 rounded bg-muted motion-safe:animate-pulse" />
          </div>
        </div>
      </div>

      <div v-else-if="!iniciadas.length && !erroIniciadas" class="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
        <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-violet-600 dark:text-violet-300">
          <i class="fa-regular fa-face-smile text-xl" aria-hidden="true" />
        </span>
        <p class="mt-4 text-sm text-muted-foreground">
          {{ soComEmail ? 'Ninguém com e-mail parou no meio da inscrição.' : 'Ninguém parou no meio da inscrição. Quem começar e não terminar aparece aqui.' }}
        </p>
      </div>

      <template v-else-if="iniciadas.length">
        <ul class="cartao-painel divide-y divide-border overflow-hidden">
          <li v-for="l in iniciadas" :key="l.id" class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <div class="flex min-w-0 flex-1 basis-64 items-center gap-3">
              <PainelAvatar :nome="l.nome" />
              <div class="min-w-0">
                <p class="truncate text-sm">{{ l.nome }}</p>
                <p class="truncate text-xs text-muted-foreground">
                  <span class="tabular-nums">{{ formatarTelefone(l.whatsapp) }}</span>
                  <template v-if="l.email"> · {{ l.email }}</template>
                </p>
              </div>
            </div>
            <div class="min-w-0 flex-1 basis-56 text-sm">
              <p class="truncate">{{ l.curso_nome || (l.tipo === 'matricula' ? 'Matrícula (curso não escolhido)' : 'Pré-matrícula') }}</p>
              <p class="text-xs text-muted-foreground">{{ ondeParou(l) }}</p>
            </div>
            <div class="flex shrink-0 items-center gap-3">
              <span
                class="inline-flex h-6 items-center rounded-full border px-2 text-[11px]"
                :class="preenchendo(l)
                  ? 'border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-200'
                  : 'border-border bg-muted text-muted-foreground'"
              >{{ preenchendo(l) ? 'Pode estar preenchendo' : `Parou ${haQuanto(l.atualizada_em)}` }}</span>
              <span v-if="!l.email" class="hidden text-xs text-muted-foreground sm:inline">sem e-mail</span>
              <PainelBotaoWhatsApp
                :numero="l.whatsapp"
                :nome="l.nome"
                :sugestao="mensagemDeVolta(l)"
                rotulo-sugestao="Usar mensagem de retorno"
                class="h-10 w-10"
              />
            </div>
          </li>
        </ul>
        <p v-if="totalIniciadas > iniciadas.length" class="text-center text-xs text-muted-foreground">
          Mostrando as {{ iniciadas.length }} mais recentes de {{ totalIniciadas }}.
        </p>
      </template>
    </div>

    <!-- =========================== Contatos =========================== -->
    <div v-show="aba === 'contatos'" id="painel-contatos" role="tabpanel" aria-labelledby="aba-contatos" class="space-y-4">
      <p class="text-sm text-muted-foreground">
        Quantos e-mails a Academy já tem guardados, por origem. Uma mesma pessoa pode aparecer em mais de uma origem.
      </p>
      <dl class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div class="cartao-painel p-4">
          <dt class="flex items-center gap-2 text-xs text-muted-foreground"><i class="fa-solid fa-users text-[11px]" aria-hidden="true" /> Inscrições enviadas</dt>
          <dd class="mt-1 text-2xl tabular-nums">{{ numero(numeros.emInscricoes) }}</dd>
          <dd class="text-xs text-muted-foreground">matrículas e pré-matrículas com e-mail</dd>
        </div>
        <div class="cartao-painel p-4">
          <dt class="flex items-center gap-2 text-xs text-muted-foreground"><i class="fa-solid fa-user-clock text-[11px]" aria-hidden="true" /> Inscrições não concluídas</dt>
          <dd class="mt-1 text-2xl tabular-nums">{{ numero(numeros.emIniciadas) }}</dd>
          <dd class="text-xs text-muted-foreground">começaram, deixaram e-mail e não enviaram</dd>
        </div>
        <div class="cartao-painel p-4">
          <dt class="flex items-center gap-2 text-xs text-muted-foreground"><i class="fa-solid fa-clipboard-list text-[11px]" aria-hidden="true" /> Formulários</dt>
          <dd class="mt-1 text-2xl tabular-nums">{{ numero(numeros.emFormularios) }}</dd>
          <dd class="text-xs text-muted-foreground">respostas com e-mail</dd>
        </div>
        <div class="cartao-painel p-4">
          <dt class="flex items-center gap-2 text-xs text-muted-foreground"><i class="fa-solid fa-bullseye text-[11px]" aria-hidden="true" /> Prospecção</dt>
          <dd class="mt-1 text-2xl tabular-nums">{{ numero(numeros.emProspeccao) }}</dd>
          <dd class="text-xs text-muted-foreground">contatos com e-mail</dd>
        </div>
      </dl>
      <p class="rounded-xl border border-border bg-secondary/40 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
        O e-mail na inscrição começou a ser pedido em 03/12/2026, então as inscrições antigas não têm.
        Para enviar para e-mails que você já tem em planilha, use a aba Listas e depois a aba Campanhas.
      </p>
    </div>

    <!-- Confirmar antes de ligar: passa a enviar e-mails de verdade -->
    <AppModal
      v-model="confirmarLigar"
      :titulo="`Ligar o fluxo ${FLUXOS.find(f => f.chave === fluxoParaLigar)?.titulo ?? ''}?`"
      :travado="trocandoFluxo !== null"
    >
      <template v-for="f in FLUXOS" :key="f.chave">
        <div v-if="f.chave === fluxoParaLigar">
          <p class="text-sm leading-relaxed">{{ f.aoLigar }}</p>
          <p class="mt-3 text-sm leading-relaxed text-muted-foreground">
            {{ f.rotulo }}: <span class="tabular-nums text-foreground">{{ numero(f.total) }}</span> ({{ f.detalhe }}).
            Ninguém recebe dois e-mails do mesmo fluxo em seguida, e quem pediu para não receber fica de fora.
          </p>
        </div>
      </template>
      <p v-if="erroFluxo" role="alert" class="mt-3 text-sm text-red-600 dark:text-red-300">{{ erroFluxo }}</p>
      <template #rodape>
        <AppButton variant="ghost" :disabled="trocandoFluxo !== null" @click="confirmarLigar = false">Agora não</AppButton>
        <AppButton :loading="trocandoFluxo !== null" @click="fluxoParaLigar && trocarFluxo(fluxoParaLigar, true)">Ligar e começar a enviar</AppButton>
      </template>
    </AppModal>

    <!-- Prévia do e-mail, com dados de exemplo -->
    <AppModal v-model="previaAberta" :titulo="previa ? `E-mail ${previa.passo} · como a pessoa recebe` : 'E-mail'" largura="lg" :travado="enviandoTeste">
      <div v-if="carregandoPrevia" class="h-96 rounded-xl bg-muted motion-safe:animate-pulse" aria-hidden="true" />
      <template v-else-if="previa">
        <dl class="mb-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
          <dt class="text-muted-foreground">De</dt>
          <dd class="break-words">Agzap Academy · contato@agzapacademy.com.br</dd>
          <dt class="text-muted-foreground">Assunto</dt>
          <dd class="break-words">{{ previa.assunto }}</dd>
          <dt class="text-muted-foreground">Prévia</dt>
          <dd class="break-words text-muted-foreground">{{ previa.previa }}</dd>
        </dl>
        <iframe
          :srcdoc="previa.html"
          title="Prévia do e-mail"
          sandbox=""
          class="h-[30rem] w-full rounded-xl border border-border bg-white"
        />
        <p class="mt-2 text-xs text-muted-foreground">Exemplo com o nome "Maria da Silva" e o curso "IA na Prática". No envio de verdade entram os dados de cada pessoa.</p>

        <div class="mt-4 grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-2">
          <AppSelect v-model="emailEscolhido" label="E-mail para testar" :opcoes="opcoesEmailTeste" :disabled="enviandoTeste" />
          <div>
            <AppInput v-model="emailTeste" label="Enviar o teste para" type="email" inputmode="email" autocomplete="email" placeholder="voce@gmail.com" :maxlength="254" />
            <p class="mt-1 text-xs text-muted-foreground">Em branco, vai para o e-mail do seu login.</p>
          </div>
        </div>
      </template>
      <p v-if="erroPrevia" role="alert" class="mt-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">{{ erroPrevia }}</p>
      <p v-if="avisoTeste" role="status" class="mt-3 rounded-xl bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-800 dark:text-emerald-200">
        <i class="fa-solid fa-check mr-1 text-xs" aria-hidden="true" /> {{ avisoTeste }}
      </p>
      <template #rodape>
        <AppButton variant="ghost" :disabled="enviandoTeste" @click="previaAberta = false">Fechar</AppButton>
        <AppButton :loading="enviandoTeste" :disabled="!previa || !prontoParaEnviar" @click="enviarTeste">
          <i class="fa-regular fa-paper-plane text-xs" aria-hidden="true" /> Enviar teste
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>
