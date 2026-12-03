<script setup lang="ts">
// Contato aberto na Prospecção (<PainelProspeccaoContato v-model :contato />):
// registrar a ligação (resultado, interesse, curso, data de retorno, quem
// ligou e observação), a mensagem de WhatsApp com "Melhorar com IA", os dados
// e anotações do contato e o histórico, cada parte numa aba. O botão de salvar
// da aba aberta fica no rodapé (sempre à vista). Registrar vai para o histórico
// e o banco copia para o contato; dá para desfazer o último registro.
import type { NivelInteresse } from '#shared/types/formularios'
import type { AtendenteProspeccao, ContatoProspeccao, MensagemProspeccao, RegistroProspeccao, ResultadoProspeccao } from '#shared/types/prospeccao'
import { NIVEIS_INTERESSE, STATUS_LEAD } from '~/components/painel/formularios/Selo.vue'
import type { Registrado } from '~/composables/useProspeccao'

interface CursoOpcao { id: string, nome: string }

const aberto = defineModel<boolean>({ default: false })
const props = withDefaults(defineProps<{
  contato: ContatoProspeccao | null
  cursos: CursoOpcao[]
  atendentes: AtendenteProspeccao[]
  /** Quem está ligando agora (escolhido no topo da página). */
  atendenteAtual: string | null
  /** Resultado já marcado ao abrir (ex.: "Pediu para retornar" na lista). */
  resultadoInicial?: ResultadoProspeccao | null
}>(), { resultadoInicial: null })
const emit = defineEmits<{
  atualizado: [contato: ContatoProspeccao]
  registrado: [registrado: Registrado]
  apagado: [id: string]
}>()

const supabase = useSupabase()
const { registrar, desfazer } = useProspeccao()
const { atualizar: atualizarFollowUp } = useFollowUp()

/** Cópia local: muda ao registrar ou salvar, e a página recebe pelo evento. */
const c = ref<ContatoProspeccao | null>(null)
const nome = computed(() => (c.value ? nomeDoContato(c.value) : ''))
const primeiroNome = computed(() => nome.value.split(' ')[0] ?? '')

const nomeDoCurso = (id: string | null) => props.cursos.find(x => x.id === id)?.nome ?? null
const nomeDoAtendente = (id: string | null) => props.atendentes.find(a => a.id === id)?.nome ?? null
const atendentesAtivos = computed(() => props.atendentes.filter(a => a.ativo))

// ---- Abas -------------------------------------------------------------------------------------
type Aba = 'registrar' | 'mensagem' | 'dados' | 'historico'
const ABAS: { valor: Aba, titulo: string, icone: string }[] = [
  { valor: 'registrar', titulo: 'Registrar contato', icone: 'fa-phone-volume' },
  { valor: 'mensagem', titulo: 'Mensagem', icone: 'fa-message' },
  { valor: 'dados', titulo: 'Dados e anotações', icone: 'fa-id-card' },
  { valor: 'historico', titulo: 'Histórico', icone: 'fa-clock-rotate-left' }
]
const aba = ref<Aba>('registrar')
const idAbas = useId()

/** Setas, Home e End trocam de aba (o foco acompanha). */
function teclarAba(e: KeyboardEvent) {
  const i = ABAS.findIndex(a => a.valor === aba.value)
  const para = e.key === 'ArrowRight' ? (i + 1) % ABAS.length
    : e.key === 'ArrowLeft' ? (i - 1 + ABAS.length) % ABAS.length
      : e.key === 'Home' ? 0
        : e.key === 'End' ? ABAS.length - 1 : -1
  if (para < 0) return
  e.preventDefault()
  aba.value = ABAS[para]!.valor
  void nextTick(() => document.getElementById(`${idAbas}-aba-${aba.value}`)?.focus())
}

// ---- Abrir ------------------------------------------------------------------------------------
// Só ao abrir ou trocar de contato (o mesmo contato atualizado pela página não zera a tela).
watch(() => (aberto.value ? props.contato?.id ?? null : null), (id) => {
  if (!id || !props.contato) return
  c.value = { ...props.contato }
  aba.value = 'registrar'
  preencherFormulario(props.resultadoInicial)
  preencherDados()
  mensagem.value = c.value.mensagem ?? ''
  sugestao.value = ''
  erroIA.value = ''
  avisoRegistro.value = ''
  avisoMensagem.value = ''
  erroEnvio.value = ''
  ultimoRegistro.value = null
  void carregarHistorico()
}, { immediate: true })

// ---- Registrar contato -------------------------------------------------------------------------
const resultado = ref<ResultadoProspeccao | ''>('')
const interesse = ref<NivelInteresse | ''>('')
const curso = ref('')
const tipoRetorno = ref<'dia' | 'mes'>('dia')
const diaRetorno = ref('')
const mesRetorno = ref('')
const anoRetorno = ref('')
const atendente = ref('')
const observacao = ref('')
const registrando = ref(false)
const erroRegistro = ref('')
const avisoRegistro = ref('')
const ultimoRegistro = ref<Registrado | null>(null)
const desfazendo = ref(false)

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const OPCOES_MES = MESES.map((m, i) => ({ valor: String(i + 1).padStart(2, '0'), rotulo: m }))
const OPCOES_ANO = computed(() => {
  const ano = Number(hojeSaoPaulo().slice(0, 4))
  return [ano, ano + 1, ano + 2].map(a => ({ valor: String(a), rotulo: String(a) }))
})

/** "2027-01-18" <-> "18/01/2027". */
const paraCampo = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
function doCampo(texto: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim())
  if (!m) return null
  const iso = `${m[3]}-${m[2]}-${m[1]}`
  const d = new Date(`${iso}T12:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null
}

function preencherFormulario(inicial: ResultadoProspeccao | null = null) {
  const x = c.value
  if (!x) return
  resultado.value = inicial ?? ''
  interesse.value = x.interesse ?? ''
  curso.value = x.curso_id ?? ''
  tipoRetorno.value = x.retorno_mes ? 'mes' : 'dia'
  diaRetorno.value = x.retorno_em && !x.retorno_mes ? paraCampo(x.retorno_em) : ''
  mesRetorno.value = x.retorno_em && x.retorno_mes ? x.retorno_em.slice(5, 7) : ''
  anoRetorno.value = x.retorno_em && x.retorno_mes ? x.retorno_em.slice(0, 4) : ''
  const padrao = props.atendenteAtual && atendentesAtivos.value.some(a => a.id === props.atendenteAtual) ? props.atendenteAtual : ''
  atendente.value = padrao
  observacao.value = ''
  erroRegistro.value = ''
}

const erroDia = computed(() => (tipoRetorno.value === 'dia' && diaRetorno.value.trim() && !doCampo(diaRetorno.value) ? 'Data inválida.' : ''))

/** Data de retorno escolhida (null = sem data). undefined = incompleta. */
const retornoEscolhido = computed<{ em: string | null, mes: boolean } | undefined>(() => {
  if (tipoRetorno.value === 'mes') {
    if (!mesRetorno.value && !anoRetorno.value) return { em: null, mes: false }
    if (!mesRetorno.value || !anoRetorno.value) return undefined
    return { em: `${anoRetorno.value}-${mesRetorno.value}-01`, mes: true }
  }
  if (!diaRetorno.value.trim()) return { em: null, mes: false }
  const iso = doCampo(diaRetorno.value)
  return iso ? { em: iso, mes: false } : undefined
})

function atalhoRetorno(dias: number) {
  tipoRetorno.value = 'dia'
  diaRetorno.value = paraCampo(diaMais(hojeSaoPaulo(), dias))
}
function limparRetorno() {
  diaRetorno.value = ''
  mesRetorno.value = ''
  anoRetorno.value = ''
}

async function registrarContato() {
  const x = c.value
  if (!x || registrando.value) return
  erroRegistro.value = ''
  if (!resultado.value) {
    erroRegistro.value = 'Escolha o resultado do contato.'
    return
  }
  const retorno = retornoEscolhido.value
  if (!retorno) {
    erroRegistro.value = tipoRetorno.value === 'mes' ? 'Escolha o mês e o ano do retorno.' : 'Confira a data do retorno (DD/MM/AAAA).'
    return
  }
  if (atendentesAtivos.value.length && !atendente.value) {
    erroRegistro.value = 'Escolha quem fez o contato.'
    return
  }
  registrando.value = true
  try {
    const r = await registrar(x, {
      resultado: resultado.value,
      interesse: interesse.value || null,
      curso_id: curso.value || null,
      retorno_em: retorno.em,
      retorno_mes: retorno.mes,
      atendente_id: atendente.value || null,
      observacao: observacao.value.trim().slice(0, 4000) || null
    })
    c.value = r.contato
    ultimoRegistro.value = r
    avisoRegistro.value = `Registrado: ${RESULTADOS_PROSPECCAO[r.registro.resultado].rotulo}.`
    emit('registrado', r)
    preencherFormulario()
    void carregarHistorico()
    void atualizarFollowUp()
  } catch {
    erroRegistro.value = 'Não foi possível registrar. Tente de novo.'
  } finally {
    registrando.value = false
  }
}

async function desfazerUltimo() {
  const r = ultimoRegistro.value
  if (!r || desfazendo.value) return
  desfazendo.value = true
  try {
    c.value = await desfazer(r)
    ultimoRegistro.value = null
    avisoRegistro.value = 'Registro desfeito.'
    emit('atualizado', c.value)
    preencherFormulario()
    void carregarHistorico()
    void atualizarFollowUp()
  } catch {
    erroRegistro.value = 'Não foi possível desfazer. Tente de novo.'
  } finally {
    desfazendo.value = false
  }
}

// ---- Mensagem e IA -------------------------------------------------------------------------------
const { enviar } = useApiPainel()
const ia = useProgressoIA(5000)
const mensagem = ref('')
const sugestao = ref('')
const erroIA = ref('')
const salvandoMensagem = ref(false)
const avisoMensagem = ref('')
const enviando = ref(false)
const erroEnvio = ref('')
const mensagemMudou = computed(() => (mensagem.value.trim() || null) !== (c.value?.mensagem ?? null))

async function melhorarComIA() {
  const texto = mensagem.value.trim()
  if (texto.length < 3 || ia.ativo.value) return
  erroIA.value = ''
  sugestao.value = ''
  ia.iniciar()
  try {
    const r = await enviar<{ mensagem: string }>('/api/ia/melhorar-mensagem', { texto, nome: c.value?.nome ?? '' })
    await ia.concluir()
    sugestao.value = r.mensagem
  } catch (e) {
    ia.cancelar()
    erroIA.value = mensagemDoErro(e, 'Não foi possível melhorar agora. Tente de novo.')
  }
}

/** Envia pelo WhatsApp do Agzap (o servidor pega o número do cadastro) e guarda o texto no contato. */
async function enviarMensagem() {
  const x = c.value
  const texto = mensagem.value.trim()
  if (!x || !texto || enviando.value) return
  enviando.value = true
  erroEnvio.value = ''
  avisoMensagem.value = ''
  try {
    const r = await enviar<{ registrada: boolean }>('/api/prospeccao/enviar-mensagem', { contatoId: x.id, texto, atendenteId: props.atendenteAtual })
    if (mensagemMudou.value) await salvarMensagem()
    avisoMensagem.value = `Mensagem enviada para ${formatarTelefone(x.whatsapp)}.${r.registrada ? '' : ' (Não entrou no histórico.)'}`
    void carregarHistorico()
  } catch (e) {
    erroEnvio.value = mensagemDoErro(e, 'Não foi possível enviar. Tente de novo.')
  } finally {
    enviando.value = false
  }
}

function usarSugestao() {
  mensagem.value = sugestao.value
  sugestao.value = ''
  void salvarMensagem()
}

async function salvarMensagem() {
  const x = c.value
  if (!x) return
  salvandoMensagem.value = true
  avisoMensagem.value = ''
  const valor = mensagem.value.trim().slice(0, 4000) || null
  const { data, error } = await supabase.from('academy_prospeccao_contatos').update({ mensagem: valor }).eq('id', x.id).select(COLUNAS_CONTATO).maybeSingle()
  salvandoMensagem.value = false
  if (error || !data) {
    avisoMensagem.value = 'Não foi possível salvar a mensagem.'
    return
  }
  c.value = data as ContatoProspeccao
  avisoMensagem.value = 'Mensagem salva.'
  emit('atualizado', c.value)
}

// ---- Dados e anotações ------------------------------------------------------------------------------
const dadoNome = ref('')
const dadoEmail = ref('')
const dadoCidade = ref('')
const anotacoes = ref('')
const salvandoDados = ref(false)
const avisoDados = ref('')

function preencherDados() {
  const x = c.value
  dadoNome.value = x?.nome ?? ''
  dadoEmail.value = x?.email ?? ''
  dadoCidade.value = x?.cidade ?? ''
  anotacoes.value = x?.observacao ?? ''
  avisoDados.value = ''
}

const erroEmail = computed(() => (dadoEmail.value.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(dadoEmail.value.trim()) ? 'E-mail inválido.' : ''))

async function salvarDados() {
  const x = c.value
  if (!x || erroEmail.value) return
  salvandoDados.value = true
  avisoDados.value = ''
  const limpar = (t: string, max: number) => t.replace(/[ \t]+/g, ' ').trim().slice(0, max) || null
  const { data, error } = await supabase.from('academy_prospeccao_contatos').update({
    nome: limpar(dadoNome.value, 120),
    email: dadoEmail.value.trim().toLowerCase().slice(0, 200) || null,
    cidade: limpar(dadoCidade.value, 120),
    observacao: anotacoes.value.trim().slice(0, 4000) || null
  }).eq('id', x.id).select(COLUNAS_CONTATO).maybeSingle()
  salvandoDados.value = false
  if (error || !data) {
    avisoDados.value = 'Não foi possível salvar. Tente de novo.'
    return
  }
  c.value = data as ContatoProspeccao
  avisoDados.value = 'Salvo.'
  emit('atualizado', c.value)
}

// ---- Histórico ------------------------------------------------------------------------------------
const historico = ref<RegistroProspeccao[]>([])
/** Mensagens de WhatsApp enviadas daqui (API do Agzap). */
const enviadas = ref<MensagemProspeccao[]>([])
type ItemHistorico = { tipo: 'registro', quando: string, r: RegistroProspeccao } | { tipo: 'mensagem', quando: string, m: MensagemProspeccao }
/** Registros de contato e mensagens enviadas juntos, do mais novo para o mais antigo. */
const linhaDoTempo = computed<ItemHistorico[]>(() => [
  ...historico.value.map(r => ({ tipo: 'registro' as const, quando: r.criado_em, r })),
  ...enviadas.value.map(m => ({ tipo: 'mensagem' as const, quando: m.criado_em, m }))
].sort((a, b) => b.quando.localeCompare(a.quando)))
const carregandoHistorico = ref(false)
const erroHistorico = ref(false)

async function carregarHistorico() {
  const id = c.value?.id
  if (!id) return
  carregandoHistorico.value = true
  erroHistorico.value = false
  const [{ data, error }, msgs] = await Promise.all([
    supabase.from('academy_prospeccao_historico')
      .select(COLUNAS_REGISTRO)
      .eq('contato_id', id)
      .order('criado_em', { ascending: false })
      .limit(100),
    supabase.from('academy_prospeccao_mensagens')
      .select('id, contato_id, texto, atendente_id, criado_em')
      .eq('contato_id', id)
      .order('criado_em', { ascending: false })
      .limit(100)
  ])
  if (c.value?.id !== id) return
  carregandoHistorico.value = false
  if (error || msgs.error) {
    erroHistorico.value = true
    return
  }
  historico.value = (data ?? []) as RegistroProspeccao[]
  enviadas.value = (msgs.data ?? []) as MensagemProspeccao[]
}

// ---- Excluir --------------------------------------------------------------------------------------
const confirmarExclusao = ref(false)
const excluindo = ref(false)
const erroExclusao = ref('')

async function excluir() {
  const x = c.value
  if (!x) return
  excluindo.value = true
  erroExclusao.value = ''
  const { error, count } = await supabase.from('academy_prospeccao_contatos').delete({ count: 'exact' }).eq('id', x.id)
  excluindo.value = false
  if (error || !count) {
    erroExclusao.value = 'Não foi possível excluir. Tente de novo.'
    return
  }
  confirmarExclusao.value = false
  aberto.value = false
  emit('apagado', x.id)
  void atualizarFollowUp()
}

const opcoesCurso = computed(() => props.cursos.map(x => ({ valor: x.id, rotulo: x.nome })))
const opcoesAtendente = computed(() => atendentesAtivos.value.map(a => ({ valor: a.id, rotulo: a.nome })))
const NIVEIS: NivelInteresse[] = ['alto', 'medio', 'baixo']
const TIPOS_RETORNO: { v: 'dia' | 'mes', r: string }[] = [{ v: 'dia', r: 'Dia exato' }, { v: 'mes', r: 'Só mês' }]
const ATALHOS_RETORNO = [{ d: 1, r: 'Amanhã' }, { d: 7, r: 'Em 7 dias' }, { d: 30, r: 'Em 30 dias' }]

const BOTAO_IA = 'inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-violet-500/30 bg-gradient-to-r from-violet-500/[0.08] to-fuchsia-500/[0.08] px-4 text-sm font-normal text-violet-800 transition-colors hover:border-violet-500/50 hover:from-violet-500/15 hover:to-fuchsia-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 dark:text-violet-200'
const CAMPO = 'w-full rounded-lg border border-border bg-secondary px-3 text-sm placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50'
const ESCOLHA = 'inline-flex min-h-[2.75rem] items-center gap-2 rounded-lg border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 sm:min-h-[2.5rem]'
</script>

<template>
  <AppModal v-model="aberto" :titulo="c ? nome : 'Contato'" largura="xl" :travado="registrando || enviando || excluindo || confirmarExclusao">
    <template v-if="c" #abas>
      <div role="tablist" aria-label="Partes do contato" class="-mb-px flex gap-1 overflow-x-auto overflow-y-hidden" @keydown="teclarAba">
        <button
          v-for="a in ABAS"
          :id="`${idAbas}-aba-${a.valor}`"
          :key="a.valor"
          type="button"
          role="tab"
          :aria-selected="aba === a.valor"
          :aria-controls="`${idAbas}-painel-${a.valor}`"
          :tabindex="aba === a.valor ? 0 : -1"
          class="relative inline-flex h-11 shrink-0 items-center gap-2 border-b-2 px-3.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500"
          :class="aba === a.valor
            ? 'border-violet-500 text-foreground'
            : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'"
          @click="aba = a.valor"
        >
          <i class="fa-solid text-[13px]" :class="[a.icone, aba === a.valor ? 'text-violet-600 dark:text-violet-300' : '']" aria-hidden="true" />
          {{ a.titulo }}
          <span v-if="a.valor === 'historico' && linhaDoTempo.length" class="rounded-full bg-muted px-1.5 text-[11px] tabular-nums text-muted-foreground">{{ linhaDoTempo.length }}</span>
        </button>
      </div>
    </template>

    <!-- Altura mínima: o modal não pula de tamanho ao trocar de aba. -->
    <div v-if="c" class="space-y-5 lg:min-h-[27rem]">
      <!-- Cabeçalho do contato -->
      <div class="flex flex-wrap items-start gap-3 rounded-xl bg-muted/60 px-3 py-3">
        <PainelAvatar :nome="nome" />
        <div class="min-w-0 flex-1 space-y-1.5 text-sm">
          <p class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span class="tabular-nums">{{ formatarTelefone(c.whatsapp) }}</span>
            <span v-if="c.email" class="truncate text-muted-foreground">{{ c.email }}</span>
            <span v-if="c.cidade" class="text-muted-foreground"><i class="fa-solid fa-location-dot mr-1 text-[10px]" aria-hidden="true" />{{ c.cidade }}</span>
          </p>
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px]" :class="STATUS_LEAD[c.status].classe">
              <span class="h-1.5 w-1.5 rounded-full" :class="STATUS_LEAD[c.status].ponto" aria-hidden="true" />
              {{ STATUS_LEAD[c.status].rotulo }}
            </span>
            <span class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px]" :class="infoResultado(c.ultimo_resultado).classe">
              <i class="fa-solid text-[10px]" :class="infoResultado(c.ultimo_resultado).icone" aria-hidden="true" />
              {{ infoResultado(c.ultimo_resultado).rotulo }}
            </span>
            <span v-if="c.interesse" class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px]" :class="NIVEIS_INTERESSE[c.interesse].classe">
              <i class="fa-solid text-[10px]" :class="NIVEIS_INTERESSE[c.interesse].icone" aria-hidden="true" />
              {{ NIVEIS_INTERESSE[c.interesse].rotulo }}
            </span>
            <PainelProspeccaoPrazo v-if="!foraDoFollowUp(c.status)" :retorno="c.retorno_em" :so-mes="c.retorno_mes" data />
          </div>
          <p class="text-xs text-muted-foreground">
            {{ nomeDoCurso(c.curso_id) ? `Curso: ${nomeDoCurso(c.curso_id)}` : 'Sem curso de interesse' }}
            · {{ c.tentativas === 1 ? '1 contato' : `${c.tentativas} contatos` }}
            <template v-if="c.ultimo_contato_em"> · último em {{ formatarDataHora(c.ultimo_contato_em) }}{{ nomeDoAtendente(c.atendente_id) ? ` por ${nomeDoAtendente(c.atendente_id)}` : '' }}</template>
          </p>
        </div>
        <div class="flex w-full gap-2 sm:w-auto">
          <a
            :href="`tel:+55${c.whatsapp}`"
            class="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 sm:h-9 sm:flex-none"
            :aria-label="`Ligar para ${primeiroNome}`"
          >
            <i class="fa-solid fa-phone text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" /> Ligar
          </a>
          <PainelBotaoWhatsApp direto :numero="c.whatsapp" :nome="nome" rotulo="WhatsApp" class="h-11 flex-1 sm:h-9 sm:flex-none" />
        </div>
      </div>

      <!-- Registrar contato: o que aconteceu à esquerda; retorno e observação à direita -->
      <div v-show="aba === 'registrar'" :id="`${idAbas}-painel-registrar`" role="tabpanel" :aria-labelledby="`${idAbas}-aba-registrar`" class="grid gap-x-8 gap-y-5 lg:grid-cols-2">
        <div class="space-y-5">
          <fieldset>
            <legend class="mb-2 text-sm text-muted-foreground">Resultado</legend>
            <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <button
                v-for="r in LISTA_RESULTADOS"
                :key="r"
                type="button"
                role="radio"
                :aria-checked="resultado === r"
                :class="[ESCOLHA, resultado === r ? RESULTADOS_PROSPECCAO[r].classe : 'border-border bg-card text-foreground hover:bg-muted']"
                @click="resultado = r"
              >
                <i class="fa-solid w-3.5 text-center text-[12px]" :class="RESULTADOS_PROSPECCAO[r].icone" aria-hidden="true" />
                <span class="text-left leading-tight">{{ RESULTADOS_PROSPECCAO[r].rotulo }}</span>
              </button>
            </div>
          </fieldset>

          <fieldset>
            <legend class="mb-2 text-sm text-muted-foreground">Interesse</legend>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="n in NIVEIS"
                :key="n"
                type="button"
                role="radio"
                :aria-checked="interesse === n"
                :class="[ESCOLHA, interesse === n ? NIVEIS_INTERESSE[n].classe : 'border-border bg-card text-foreground hover:bg-muted']"
                @click="interesse = n"
              >
                <i class="fa-solid text-[12px]" :class="NIVEIS_INTERESSE[n].icone" aria-hidden="true" />
                {{ n === 'alto' ? 'Altamente interessado' : NIVEIS_INTERESSE[n].rotulo }}
              </button>
              <button
                type="button"
                role="radio"
                :aria-checked="!interesse"
                :class="[ESCOLHA, !interesse ? 'border-violet-500/40 bg-violet-500/10 text-violet-800 dark:text-violet-200' : 'border-border bg-card text-muted-foreground hover:bg-muted']"
                @click="interesse = ''"
              >
                Não sei
              </button>
            </div>
          </fieldset>

          <div class="grid gap-3 sm:grid-cols-2">
            <AppSelect v-model="curso" label="Curso de interesse" :opcoes="opcoesCurso" placeholder="Sem curso definido" permitir-vazio />
            <AppSelect
              v-model="atendente"
              label="Quem fez o contato"
              :opcoes="opcoesAtendente"
              :placeholder="opcoesAtendente.length ? 'Escolha quem ligou' : 'Cadastre quem liga'"
            />
          </div>
        </div>
        <div class="space-y-5">
          <!-- Retorno / quando quer participar -->
          <fieldset class="space-y-2">
            <legend class="text-sm text-muted-foreground">Retornar em / quando quer entrar na turma</legend>
            <div class="flex flex-wrap items-center gap-2">
              <div role="radiogroup" aria-label="Tipo de data" class="inline-flex rounded-lg border border-border bg-card p-0.5">
                <button
                  v-for="t in TIPOS_RETORNO"
                  :key="t.v"
                  type="button"
                  role="radio"
                  :aria-checked="tipoRetorno === t.v"
                  class="h-9 rounded-md px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                  :class="tipoRetorno === t.v ? 'bg-violet-500/10 text-violet-800 dark:text-violet-100' : 'text-muted-foreground hover:text-foreground'"
                  @click="tipoRetorno = t.v"
                >{{ t.r }}</button>
              </div>
              <template v-if="tipoRetorno === 'dia'">
                <button v-for="a in ATALHOS_RETORNO" :key="a.d" type="button" class="h-9 rounded-lg px-2.5 text-xs text-violet-700 transition-colors hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300 dark:hover:bg-violet-500/10" @click="atalhoRetorno(a.d)">
                  {{ a.r }}
                </button>
              </template>
              <button
                v-if="diaRetorno || mesRetorno || anoRetorno"
                type="button"
                class="h-9 rounded-lg px-2.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                @click="limparRetorno"
              >
                <i class="fa-solid fa-xmark mr-1 text-[10px]" aria-hidden="true" /> Sem data
              </button>
            </div>
            <div v-if="tipoRetorno === 'dia'" class="max-w-xs">
              <PainelDataPicker v-model="diaRetorno" label="Data" :erro="erroDia" />
            </div>
            <div v-else class="grid max-w-sm grid-cols-2 gap-2">
              <AppSelect v-model="mesRetorno" label="Mês" :opcoes="OPCOES_MES" placeholder="Mês" permitir-vazio />
              <AppSelect v-model="anoRetorno" label="Ano" :opcoes="OPCOES_ANO" placeholder="Ano" permitir-vazio />
            </div>
            <p class="text-xs text-muted-foreground">Ex.: “só quer em janeiro” = Só mês › janeiro. Aparece no follow-up e no sininho quando estiver perto.</p>
          </fieldset>

          <div>
            <label for="obs-registro" class="mb-1.5 block text-sm text-muted-foreground">Observação deste contato</label>
            <textarea
              id="obs-registro"
              v-model="observacao"
              rows="4"
              maxlength="4000"
              placeholder="O que foi falado, o que a pessoa pediu..."
              :class="[CAMPO, 'py-2.5']"
            />
          </div>
        </div>
      </div>

      <!-- Mensagem de WhatsApp -->
      <div v-show="aba === 'mensagem'" :id="`${idAbas}-painel-mensagem`" role="tabpanel" :aria-labelledby="`${idAbas}-aba-mensagem`" class="space-y-3">
        <p class="text-sm text-muted-foreground">Escreva, peça para a IA melhorar e envie: a mensagem sai pelo WhatsApp do Agzap.</p>
        <div>
          <label for="mensagem-contato" class="sr-only">Mensagem para {{ primeiroNome }}</label>
          <textarea
            id="mensagem-contato"
            v-model="mensagem"
            rows="7"
            maxlength="1500"
            :placeholder="`Oi, ${primeiroNome === 'Sem' ? 'tudo bem' : primeiroNome}! Aqui é da Agzap Academy...`"
            :class="[CAMPO, 'py-2.5']"
          />
          <p class="mt-1 text-right text-[11px] tabular-nums text-muted-foreground">{{ mensagem.length }}/1500</p>
        </div>

        <PainelProgressoIA
          v-if="ia.ativo.value"
          :porcentagem="ia.porcentagem.value"
          :frases="['Lendo a sua mensagem', 'Deixando mais clara', 'Revisando o tom']"
        />
        <p v-if="erroIA" role="alert" class="text-sm text-red-600 dark:text-red-300">{{ erroIA }}</p>

        <div v-if="sugestao" class="space-y-2 rounded-xl border border-violet-500/25 bg-gradient-to-br from-violet-500/[0.06] to-fuchsia-500/[0.04] p-3" role="status">
          <p class="flex items-center gap-2 text-xs text-violet-800 dark:text-violet-200">
            <i class="fa-solid fa-wand-magic-sparkles text-[11px]" aria-hidden="true" /> Sugestão da IA
          </p>
          <p class="whitespace-pre-line text-sm">{{ sugestao }}</p>
          <div class="flex flex-wrap justify-end gap-2 pt-1">
            <AppButton variant="ghost" size="sm" @click="sugestao = ''">Manter a minha</AppButton>
            <AppButton size="sm" @click="usarSugestao">
              <i class="fa-solid fa-check text-xs" aria-hidden="true" /> Usar esta
            </AppButton>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button type="button" :class="BOTAO_IA" :disabled="mensagem.trim().length < 3 || ia.ativo.value" @click="melhorarComIA">
            <i class="fa-solid fa-wand-magic-sparkles text-[13px] text-violet-600 dark:text-violet-300" aria-hidden="true" /> Melhorar com IA
          </button>
          <PainelBotaoWhatsApp
            v-if="mensagem.trim()"
            direto
            :numero="c.whatsapp"
            :nome="nome"
            :texto="mensagem.trim()"
            rotulo="Abrir no meu WhatsApp"
            class="h-10"
          />
        </div>
      </div>

      <!-- Dados e anotações -->
      <div v-show="aba === 'dados'" :id="`${idAbas}-painel-dados`" role="tabpanel" :aria-labelledby="`${idAbas}-aba-dados`" class="space-y-3">
        <div class="grid gap-3 sm:grid-cols-3">
          <div>
            <label for="dado-nome" class="mb-1.5 block text-sm text-muted-foreground">Nome</label>
            <input id="dado-nome" v-model="dadoNome" type="text" maxlength="120" :class="[CAMPO, 'h-11']">
          </div>
          <div>
            <label for="dado-email" class="mb-1.5 block text-sm text-muted-foreground">E-mail</label>
            <input id="dado-email" v-model="dadoEmail" type="email" maxlength="200" :aria-invalid="erroEmail ? true : undefined" :class="[CAMPO, 'h-11']">
            <p v-if="erroEmail" class="mt-1 text-xs text-red-600 dark:text-red-400">{{ erroEmail }}</p>
          </div>
          <div>
            <label for="dado-cidade" class="mb-1.5 block text-sm text-muted-foreground">Cidade</label>
            <input id="dado-cidade" v-model="dadoCidade" type="text" maxlength="120" :class="[CAMPO, 'h-11']">
          </div>
          <div class="sm:col-span-3">
            <label for="dado-anotacoes" class="mb-1.5 block text-sm text-muted-foreground">Observação (anotações livres)</label>
            <textarea id="dado-anotacoes" v-model="anotacoes" rows="6" maxlength="4000" :class="[CAMPO, 'py-2.5']" />
          </div>
        </div>
        <p v-if="c.observacao_origem" class="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          <span class="text-foreground">Da planilha:</span> {{ c.observacao_origem }}
        </p>
      </div>

      <!-- Histórico -->
      <div v-show="aba === 'historico'" :id="`${idAbas}-painel-historico`" role="tabpanel" :aria-labelledby="`${idAbas}-aba-historico`">
        <div v-if="carregandoHistorico && !linhaDoTempo.length" class="space-y-2" aria-hidden="true">
          <div v-for="n in 2" :key="n" class="h-14 rounded-xl bg-muted motion-safe:animate-pulse" />
        </div>
        <p v-else-if="erroHistorico" role="alert" class="text-sm text-muted-foreground">
          Não carregou. <button type="button" class="underline underline-offset-2" @click="carregarHistorico">Tentar de novo</button>
        </p>
        <p v-else-if="!linhaDoTempo.length" class="py-4 text-center text-sm text-muted-foreground">Nenhum contato registrado nem mensagem enviada ainda.</p>
        <ol v-else class="space-y-3">
          <template v-for="i in linhaDoTempo" :key="`${i.tipo}-${i.tipo === 'registro' ? i.r.id : i.m.id}`">
          <li v-if="i.tipo === 'mensagem'" class="relative border-l-2 border-emerald-500/50 pl-3">
            <span class="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-800 dark:text-emerald-200">
              <i class="fa-brands fa-whatsapp text-[11px]" aria-hidden="true" /> Mensagem enviada
            </span>
            <p class="mt-1 text-xs text-muted-foreground">{{ formatarDataHora(i.m.criado_em) }}{{ nomeDoAtendente(i.m.atendente_id) ? ` · ${nomeDoAtendente(i.m.atendente_id)}` : '' }}</p>
            <p class="mt-1 whitespace-pre-line break-words text-sm">{{ i.m.texto }}</p>
          </li>
          <li v-else class="relative border-l-2 border-border pl-3">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px]" :class="RESULTADOS_PROSPECCAO[i.r.resultado].classe">
                <i class="fa-solid text-[10px]" :class="RESULTADOS_PROSPECCAO[i.r.resultado].icone" aria-hidden="true" />
                {{ RESULTADOS_PROSPECCAO[i.r.resultado].rotulo }}
              </span>
              <span v-if="i.r.interesse" class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]" :class="NIVEIS_INTERESSE[i.r.interesse].classe">
                <i class="fa-solid text-[10px]" :class="NIVEIS_INTERESSE[i.r.interesse].icone" aria-hidden="true" />
                {{ NIVEIS_INTERESSE[i.r.interesse].curto }}
              </span>
            </div>
            <p class="mt-1 text-xs text-muted-foreground">
              {{ formatarDataHora(i.r.criado_em) }}{{ nomeDoAtendente(i.r.atendente_id) ? ` · ${nomeDoAtendente(i.r.atendente_id)}` : '' }}
              <template v-if="nomeDoCurso(i.r.curso_id)"> · {{ nomeDoCurso(i.r.curso_id) }}</template>
              <template v-if="i.r.retorno_em"> · retorno: {{ textoDoRetorno(i.r.retorno_em, i.r.retorno_mes) }}</template>
            </p>
            <p v-if="i.r.observacao" class="mt-1 whitespace-pre-line text-sm">{{ i.r.observacao }}</p>
          </li>
          </template>
        </ol>
      </div>
    </div>

    <!-- Rodapé: excluir à esquerda; o aviso e o botão de salvar da aba aberta à direita -->
    <template #rodape>
      <AppButton variant="ghost" class="mr-auto text-red-600 hover:bg-red-500/10 dark:text-red-300" @click="erroExclusao = ''; confirmarExclusao = true">
        <i class="fa-regular fa-trash-can text-xs" aria-hidden="true" /> Excluir contato
      </AppButton>

      <template v-if="aba === 'registrar'">
        <p v-if="erroRegistro" role="alert" class="self-center text-sm text-red-600 dark:text-red-300">{{ erroRegistro }}</p>
        <p v-else-if="avisoRegistro" role="status" class="flex items-center gap-2 self-center text-sm text-emerald-700 dark:text-emerald-300">
          <i class="fa-solid fa-check text-xs" aria-hidden="true" /> {{ avisoRegistro }}
          <button v-if="ultimoRegistro" type="button" class="rounded px-1 text-foreground underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-60" :disabled="desfazendo" @click="desfazerUltimo">
            Desfazer
          </button>
        </p>
      </template>
      <p v-else-if="aba === 'mensagem' && erroEnvio" role="alert" class="self-center text-sm text-red-600 dark:text-red-300">{{ erroEnvio }}</p>
      <span v-else-if="aba === 'mensagem' && avisoMensagem" role="status" class="self-center text-sm text-muted-foreground">{{ avisoMensagem }}</span>
      <span v-else-if="aba === 'dados' && avisoDados" role="status" class="self-center text-sm text-muted-foreground">{{ avisoDados }}</span>

      <AppButton variant="ghost" @click="aberto = false">Fechar</AppButton>
      <AppButton v-if="aba === 'registrar'" :loading="registrando" @click="registrarContato">
        <i v-if="!registrando" class="fa-solid fa-check text-xs" aria-hidden="true" /> Registrar contato
      </AppButton>
      <template v-else-if="aba === 'mensagem'">
        <AppButton variant="outline" :loading="salvandoMensagem && !enviando" :disabled="!mensagemMudou || enviando" @click="salvarMensagem">Salvar mensagem</AppButton>
        <AppButton :loading="enviando" :disabled="!mensagem.trim()" @click="enviarMensagem">
          <i v-if="!enviando" class="fa-solid fa-paper-plane text-xs" aria-hidden="true" /> Enviar mensagem
        </AppButton>
      </template>
      <AppButton v-else-if="aba === 'dados'" :loading="salvandoDados" :disabled="!!erroEmail" @click="salvarDados">
        <i v-if="!salvandoDados" class="fa-solid fa-check text-xs" aria-hidden="true" /> Salvar dados
      </AppButton>
    </template>
  </AppModal>

  <AppModal v-model="confirmarExclusao" titulo="Excluir contato" largura="sm" :travado="excluindo">
    <div v-if="c" class="space-y-3 text-sm">
      <p>Excluir <strong class="font-medium">{{ nome }}</strong> ({{ formatarTelefone(c.whatsapp) }}) da Prospecção?</p>
      <p class="text-muted-foreground">O histórico de contatos também é apagado. Não dá para desfazer.</p>
      <p v-if="erroExclusao" role="alert" class="text-red-600 dark:text-red-300">{{ erroExclusao }}</p>
    </div>
    <template #rodape>
      <AppButton variant="ghost" :disabled="excluindo" @click="confirmarExclusao = false">Cancelar</AppButton>
      <AppButton variant="destructive" :loading="excluindo" @click="excluir">
        <i v-if="!excluindo" class="fa-regular fa-trash-can" aria-hidden="true" /> Excluir
      </AppButton>
    </template>
  </AppModal>
</template>
