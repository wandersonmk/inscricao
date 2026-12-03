<script setup lang="ts">
// Assistente de cursos (<PainelCursosAssistente v-model @criado @abrir />):
// gaveta lateral com uma conversa com a IA (Claude). A pessoa conta como é o
// curso, a IA pergunta o que falta e mostra o resumo; depois do "pode criar",
// o servidor confere tudo e cria o curso (POST /api/ia/curso-chat). Ao lado,
// a prévia do curso vai sendo preenchida. A conversa continua ao fechar e
// reabrir a gaveta; "Recomeçar" apaga.
// No alto, Curso / Palestra: em Palestra, a IA monta a palestra a partir de
// uma frase (<PainelPalestrasCriarIA>) e o cadastro dela abre preenchido na
// página Palestras, para a equipe conferir data, hora e local.
import { VALOR_MINIMO_ASAAS } from '#shared/utils/cartao'

const aberto = defineModel<boolean>({ default: false })
const props = withDefaults(defineProps<{
  /** Com o que a gaveta abre (a pessoa pode trocar no alto). */
  modoInicial?: 'curso' | 'palestra'
}>(), { modoInicial: 'curso' })
const emit = defineEmits<{ criado: [curso: Curso], abrir: [curso: Curso] }>()

type Modo = 'curso' | 'palestra'
const MODOS: { valor: Modo, rotulo: string, icone: string }[] = [
  { valor: 'curso', rotulo: 'Curso', icone: 'fa-book-open' },
  { valor: 'palestra', rotulo: 'Palestra', icone: 'fa-microphone-lines' }
]
const modo = ref<Modo>(props.modoInicial)
watch(aberto, (agora) => {
  if (agora) modo.value = props.modoInicial
})
watch(modo, (atual) => {
  confirmandoRecomeco.value = false
  if (atual === 'curso') {
    nextTick(() => {
      ajustarAltura()
      rolarParaFim()
      campo.value?.focus()
    })
  }
})

/** Palestra montada pela IA: o cadastro abre preenchido na página Palestras. */
const rascunhoPalestra = useState<RascunhoPalestra | null>('palestra-rascunho-ia', () => null)
function aoGerarPalestra(r: RascunhoPalestra) {
  rascunhoPalestra.value = r
  fechar()
  void navigateTo('/painel/palestras')
}

/** O que a IA já sabe do curso (mesmo formato do servidor; null = não informado). */
interface RascunhoCurso {
  nome: string | null
  subtitulo: string | null
  valor: number | null
  matricula_aberta: boolean | null
  mostrar_na_pre_matricula: boolean | null
  ordem: number | null
  parcelas_max: number | null
  juros: 'escola' | 'aluno' | 'misto' | null
  sem_juros_ate: number | null
  vagas: number | null
  carga_horas: number | null
  encontros: number | null
  inicio: string | null
  agenda: string | null
  horario: string | null
  nivel: string | null
  professor: string | null
  chave_pix: string | null
  pix_titular: string | null
  whatsapp_comprovante: string | null
  link_pagamento: string | null
}
interface RespostaChat { resposta: string, curso: RascunhoCurso | null, criado: Curso | null }
interface Mensagem { role: 'user' | 'assistant', content: string, erro?: boolean }

const MAX_TEXTO = 2000
const MAX_MENSAGENS = 30
const SUGESTOES = [
  'Curso de IA, R$ 297, 3x sem juros, começa 9/1, terças 19h às 22h, 20 vagas',
  'Workshop de automação com IA, R$ 97 à vista, sábado das 9h às 13h',
  'Curso de criação de aplicativos, ainda sem data, só na pré-matrícula'
]

const { enviar } = useApiPainel()
const idTitulo = useId()
const idCampo = useId()
const idPrevia = useId()

const mensagens = ref<Mensagem[]>([])
const rascunho = ref<RascunhoCurso | null>(null)
const criado = ref<Curso | null>(null)
const texto = ref('')
const pensando = ref(false)
const semClaude = ref(false)
const confirmandoRecomeco = ref(false)
/** Celular: a prévia fica recolhida acima da conversa. */
const mostrarPrevia = ref(false)
const lista = ref<HTMLElement | null>(null)
const campo = ref<HTMLTextAreaElement | null>(null)
/** Recomeçar descarta a resposta que ainda estava a caminho. */
let versao = 0

const historico = computed(() => mensagens.value.filter(m => !m.erro).map(({ role, content }) => ({ role, content })))
const comecou = computed(() => mensagens.value.some(m => m.role === 'user'))
const cheia = computed(() => historico.value.length >= MAX_MENSAGENS)
const podeEscrever = computed(() => !criado.value && !cheia.value)

function rolarParaFim() {
  nextTick(() => {
    const el = lista.value
    if (el) el.scrollTop = el.scrollHeight
  })
}

function ajustarAltura() {
  const el = campo.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, 160)}px`
}

async function mandar(conteudo = texto.value) {
  const t = conteudo.trim().slice(0, MAX_TEXTO)
  if (!t || pensando.value || !podeEscrever.value) return
  texto.value = ''
  nextTick(ajustarAltura)
  confirmandoRecomeco.value = false
  mensagens.value = mensagens.value.filter(m => !m.erro)
  mensagens.value.push({ role: 'user', content: t })
  await responder()
}

/** Manda a conversa (sem os avisos de erro) e mostra a resposta da IA. */
async function responder() {
  mensagens.value = mensagens.value.filter(m => !m.erro)
  if (mensagens.value[mensagens.value.length - 1]?.role !== 'user') return
  const minha = ++versao
  pensando.value = true
  semClaude.value = false
  rolarParaFim()
  try {
    const r = await enviar<RespostaChat>('/api/ia/curso-chat', { mensagens: historico.value, rascunho: rascunho.value })
    if (minha !== versao) return
    if (r.curso) rascunho.value = r.curso
    mensagens.value.push({ role: 'assistant', content: r.resposta })
    if (r.criado) {
      criado.value = r.criado
      emit('criado', r.criado)
    }
  } catch (erro) {
    if (minha !== versao) return
    semClaude.value = (erro as { statusCode?: number })?.statusCode === 412
    mensagens.value.push({ role: 'assistant', content: mensagemDoErro(erro, 'Não consegui responder agora. Tente de novo.'), erro: true })
  } finally {
    if (minha === versao) {
      pensando.value = false
      rolarParaFim()
      if (!criado.value) nextTick(() => campo.value?.focus())
    }
  }
}

function aoTeclar(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    void mandar()
  }
}

function recomecar() {
  versao++
  mensagens.value = []
  rascunho.value = null
  criado.value = null
  texto.value = ''
  pensando.value = false
  semClaude.value = false
  confirmandoRecomeco.value = false
  mostrarPrevia.value = false
  nextTick(() => {
    ajustarAltura()
    campo.value?.focus()
  })
}

/** Conversa em andamento pede confirmação (na própria barra) antes de apagar. */
function pedirRecomeco() {
  if (comecou.value && !criado.value) confirmandoRecomeco.value = true
  else recomecar()
}

// ---- Gaveta: Esc fecha, a página atrás não rola, o foco volta ao botão ----
function fechar() {
  aberto.value = false
}

function aoTeclarJanela(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  if (confirmandoRecomeco.value) confirmandoRecomeco.value = false
  else fechar()
}

let ligada = false
let focoAntes: HTMLElement | null = null
function ligarGaveta(ligar: boolean) {
  if (!import.meta.client || ligar === ligada) return
  ligada = ligar
  if (ligar) {
    focoAntes = document.activeElement instanceof HTMLElement ? document.activeElement : null
    window.addEventListener('keydown', aoTeclarJanela)
    document.body.style.overflow = 'hidden'
    nextTick(() => {
      ajustarAltura()
      rolarParaFim()
      campo.value?.focus()
    })
  }
  else {
    window.removeEventListener('keydown', aoTeclarJanela)
    document.body.style.overflow = ''
    confirmandoRecomeco.value = false
    focoAntes?.focus()
    focoAntes = null
  }
}
watch(aberto, ligarGaveta, { immediate: true })
onBeforeUnmount(() => ligarGaveta(false))

// ---- Prévia ----------------------------------------------------------------
const valor = computed(() => rascunho.value?.valor ?? null)

const parcelamento = computed(() => {
  const c = rascunho.value
  if (!c?.parcelas_max) return ''
  const max = c.parcelas_max
  if (max <= 1) return 'só à vista no cartão'
  const semJuros = !c.juros || c.juros === 'escola' ? max : c.juros === 'aluno' ? 1 : (c.sem_juros_ate ?? 1)
  const textoCartao = textoParcelas({ parcelas: semJuros, parcelasMax: max })
  return textoCartao ? `até ${textoCartao}` : ''
})

const turma = computed(() => {
  const c = rascunho.value
  const semana = c?.inicio ? formatarDiaSemana(c.inicio) : ''
  return [
    { icone: 'fa-calendar', rotulo: 'Início', texto: c?.inicio ? (semana ? `${formatarDia(c.inicio)} (${semana.toLowerCase()})` : c.inicio) : '' },
    { icone: 'fa-calendar-check', rotulo: 'Dias', texto: c?.agenda ?? '' },
    { icone: 'fa-clock', rotulo: 'Horário', texto: c?.horario ?? '' },
    { icone: 'fa-hourglass-half', rotulo: 'Carga', texto: [c?.carga_horas && `${c.carga_horas} horas`, c?.encontros && `${c.encontros} encontros`].filter(Boolean).join(' · ') },
    { icone: 'fa-user-group', rotulo: 'Vagas', texto: c?.vagas ? `${c.vagas} vagas` : c ? 'Sem limite' : '' },
    { icone: 'fa-signal', rotulo: 'Nível', texto: c?.nivel ?? '' },
    { icone: 'fa-chalkboard-user', rotulo: 'Professor', texto: c?.professor ?? '' }
  ]
})

const temReserva = computed(() => !!(rascunho.value?.chave_pix || rascunho.value?.link_pagamento))

/** O que ainda impede de criar (as mesmas regras que o servidor confere). */
const faltando = computed(() => {
  const c = rascunho.value
  const itens: string[] = []
  if (!c?.nome) itens.push('nome do curso')
  if (c?.matricula_aberta && c.valor === null) itens.push('valor (para abrir a matrícula)')
  if (c && c.valor !== null && c.valor < VALOR_MINIMO_ASAAS) itens.push('valor mínimo de R$ 5,00')
  return itens
})

const situacao = computed(() => {
  if (criado.value) return { texto: 'Criado', classe: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' }
  if (!rascunho.value) return { texto: 'Em branco', classe: 'border-border text-muted-foreground' }
  if (faltando.value.length) return { texto: 'Faltam dados', classe: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300' }
  return { texto: 'Em revisão', classe: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300' }
})
</script>

<template>
  <Teleport to="body">
    <Transition name="gaveta">
      <div v-if="aberto" class="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]" @click.self="fechar">
        <section
          role="dialog"
          aria-modal="true"
          :aria-labelledby="idTitulo"
          class="painel flex h-full w-full max-w-5xl flex-col border-l border-border bg-card text-card-foreground shadow-2xl"
        >
          <!-- Cabeçalho -->
          <header class="flex shrink-0 items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
            <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white" aria-hidden="true">
              <i class="fa-solid fa-wand-magic-sparkles text-sm" />
            </span>
            <div class="min-w-0 flex-1">
              <h2 :id="idTitulo" class="text-base font-medium leading-tight">{{ modo === 'palestra' ? 'Criar palestra com IA' : 'Criar curso com IA' }}</h2>
              <p class="mt-0.5 hidden truncate text-xs text-muted-foreground sm:block">
                {{ modo === 'palestra'
                  ? 'Conte como é a palestra. Eu monto e você confere data, hora e local.'
                  : 'Conte como é o curso. Eu pergunto o que faltar e crio para você.' }}
              </p>
            </div>

            <div v-if="confirmandoRecomeco" class="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 py-1 pl-3 pr-1 text-xs text-amber-800 dark:text-amber-200" role="alert">
              <span class="hidden sm:inline">Apagar a conversa?</span>
              <span class="sm:hidden">Apagar?</span>
              <button type="button" class="rounded-md px-2 py-1 transition-colors hover:bg-amber-500/15" @click="confirmandoRecomeco = false">Não</button>
              <button type="button" class="rounded-md bg-amber-600 px-2 py-1 text-white transition-colors hover:bg-amber-700" @click="recomecar">Apagar</button>
            </div>
            <AppButton v-else-if="comecou && modo === 'curso'" variant="ghost" size="sm" @click="pedirRecomeco">
              <i class="fa-solid fa-rotate-left text-xs" aria-hidden="true" /> Recomeçar
            </AppButton>

            <button
              type="button"
              class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              aria-label="Fechar"
              @click="fechar"
            >
              <i class="fa-solid fa-xmark" aria-hidden="true" />
            </button>
          </header>

          <!-- Curso ou palestra -->
          <div class="flex shrink-0 items-center gap-3 border-b border-border px-4 py-2 sm:px-5">
            <div role="tablist" aria-label="O que criar" class="inline-flex rounded-lg bg-muted p-1">
              <button
                v-for="m in MODOS"
                :key="m.valor"
                type="button"
                role="tab"
                :aria-selected="modo === m.valor"
                class="inline-flex h-8 items-center gap-2 rounded-md px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                :class="modo === m.valor ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
                @click="modo = m.valor"
              >
                <i class="fa-solid text-[12px]" :class="[m.icone, modo === m.valor ? 'text-violet-600 dark:text-violet-300' : '']" aria-hidden="true" />
                {{ m.rotulo }}
              </button>
            </div>
            <p class="hidden text-xs text-muted-foreground md:block">
              {{ modo === 'palestra' ? 'Palestra: data, local, inscrição com nome e WhatsApp e ingresso com QR Code.' : 'Curso: valor, parcelas, turma e matrícula no site.' }}
            </p>
          </div>

          <div v-if="modo === 'palestra'" class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <PainelPalestrasCriarIA @gerado="aoGerarPalestra" />
          </div>

          <div v-else class="flex min-h-0 flex-1 flex-col lg:flex-row">
            <!-- Prévia (à direita; no celular, recolhida acima da conversa) -->
            <aside class="flex shrink-0 flex-col border-b border-border bg-muted/30 lg:order-2 lg:min-h-0 lg:w-[21rem] lg:border-b-0 lg:border-l xl:w-[23rem]">
              <button
                type="button"
                class="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm lg:hidden"
                :aria-expanded="mostrarPrevia"
                :aria-controls="idPrevia"
                @click="mostrarPrevia = !mostrarPrevia"
              >
                <i class="fa-regular fa-rectangle-list text-muted-foreground" aria-hidden="true" />
                <span class="flex-1">Prévia do curso</span>
                <span class="rounded-full border px-2 py-0.5 text-[11px]" :class="situacao.classe">{{ situacao.texto }}</span>
                <i class="fa-solid fa-chevron-down text-xs text-muted-foreground transition-transform" :class="{ 'rotate-180': mostrarPrevia }" aria-hidden="true" />
              </button>

              <div
                :id="idPrevia"
                class="max-h-[45dvh] space-y-3 overflow-y-auto overscroll-contain px-4 pb-4 lg:block lg:max-h-none lg:min-h-0 lg:flex-1 lg:py-4"
                :class="mostrarPrevia ? 'block' : 'hidden'"
              >
                <div class="hidden items-center justify-between gap-2 lg:flex">
                  <h3 class="text-sm font-medium">Prévia do curso</h3>
                  <span class="rounded-full border px-2 py-0.5 text-[11px]" :class="situacao.classe">{{ situacao.texto }}</span>
                </div>

                <!-- Nome, situação e valor -->
                <article class="cartao-painel p-4">
                  <p class="break-words text-[15px] font-medium leading-snug" :class="{ 'text-muted-foreground/70': !rascunho?.nome }">
                    {{ rascunho?.nome || 'Nome do curso' }}
                  </p>
                  <p class="mt-0.5 break-words text-xs" :class="rascunho?.subtitulo ? 'text-muted-foreground' : 'text-muted-foreground/60'">
                    {{ rascunho?.subtitulo || 'Frase abaixo do nome (opcional)' }}
                  </p>
                  <div class="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                    <span
                      class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5"
                      :class="rascunho?.matricula_aberta ? 'border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-300' : 'border-border text-muted-foreground'"
                    >
                      <span class="h-1.5 w-1.5 rounded-full" :class="rascunho?.matricula_aberta ? 'bg-green-500' : 'bg-muted-foreground/50'" aria-hidden="true" />
                      {{ rascunho?.matricula_aberta ? 'Matrícula aberta' : 'Matrícula fechada' }}
                    </span>
                    <span
                      class="rounded-full border px-2 py-0.5"
                      :class="rascunho?.mostrar_na_pre_matricula === false ? 'border-border text-muted-foreground' : 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300'"
                    >
                      {{ rascunho?.mostrar_na_pre_matricula === false ? 'Fora da pré-matrícula' : 'Na pré-matrícula' }}
                    </span>
                  </div>
                  <div class="mt-3 flex flex-wrap items-baseline gap-x-2">
                    <p class="text-lg font-medium tracking-tight tabular-nums" :class="{ 'text-muted-foreground/70': valor === null }">
                      {{ valor === null ? 'Sem valor' : formatarMoeda(valor) }}
                    </p>
                    <p v-if="parcelamento" class="text-xs text-muted-foreground">{{ parcelamento }}</p>
                  </div>
                </article>

                <!-- Turma -->
                <section class="rounded-xl border border-border bg-card p-3.5">
                  <h4 class="text-xs text-muted-foreground">Turma</h4>
                  <dl class="mt-2.5 space-y-2">
                    <div v-for="d in turma" :key="d.rotulo" class="flex items-start gap-2.5 text-[13px]">
                      <i class="fa-solid mt-0.5 w-4 shrink-0 text-center text-xs text-muted-foreground" :class="d.icone" aria-hidden="true" />
                      <dt class="w-[4.5rem] shrink-0 text-muted-foreground">{{ d.rotulo }}</dt>
                      <dd class="min-w-0 break-words" :class="{ 'text-muted-foreground/60': !d.texto }">{{ d.texto || 'Não informado' }}</dd>
                    </div>
                  </dl>
                </section>

                <!-- Pagamento reserva (só se foi informado) -->
                <section v-if="temReserva" class="rounded-xl border border-border bg-card p-3.5">
                  <h4 class="text-xs text-muted-foreground">Pagamento reserva</h4>
                  <dl class="mt-2.5 space-y-2 text-[13px]">
                    <div v-if="rascunho?.chave_pix" class="flex items-start gap-2.5">
                      <i class="fa-brands fa-pix mt-0.5 w-4 shrink-0 text-center text-xs text-teal-600 dark:text-teal-300" aria-hidden="true" />
                      <dt class="sr-only">Pix direto</dt>
                      <dd class="min-w-0 break-words">
                        {{ formatarChavePix(rascunho.chave_pix) }}
                        <span v-if="rascunho.pix_titular" class="block text-xs text-muted-foreground">{{ rascunho.pix_titular }}</span>
                        <span v-if="rascunho.whatsapp_comprovante" class="block text-xs text-muted-foreground">Comprovante: {{ formatarTelefone(rascunho.whatsapp_comprovante) }}</span>
                      </dd>
                    </div>
                    <div v-if="rascunho?.link_pagamento" class="flex items-start gap-2.5">
                      <i class="fa-solid fa-link mt-0.5 w-4 shrink-0 text-center text-xs text-muted-foreground" aria-hidden="true" />
                      <dt class="sr-only">Link reserva</dt>
                      <dd class="min-w-0 truncate" :title="rascunho.link_pagamento">{{ rascunho.link_pagamento }}</dd>
                    </div>
                  </dl>
                </section>

                <p v-if="comecou && faltando.length && !criado" class="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-800 ring-1 ring-inset ring-amber-500/30 dark:text-amber-200">
                  Falta: {{ faltando.join(', ') }}.
                </p>
                <p class="text-[11px] leading-relaxed text-muted-foreground">
                  A prévia acompanha a conversa. O curso só é criado depois que você confirmar o resumo.
                </p>
              </div>
            </aside>

            <!-- Conversa -->
            <div class="flex min-h-0 flex-1 flex-col lg:order-1">
              <p v-if="semClaude" class="mx-4 mt-3 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-800 ring-1 ring-inset ring-amber-500/30 sm:mx-5 dark:text-amber-200" role="alert">
                <i class="fa-solid fa-plug-circle-exclamation mr-1" aria-hidden="true" />
                O Claude não está conectado.
                <NuxtLink to="/painel/configuracoes" class="underline underline-offset-2" @click="fechar">Conectar em Configurações</NuxtLink>
              </p>

              <div ref="lista" class="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5" aria-live="polite" aria-relevant="additions text">
                <!-- Saudação -->
                <div class="flex items-end gap-2">
                  <span class="avatar" aria-hidden="true"><i class="fa-solid fa-wand-magic-sparkles" /></span>
                  <div class="bolha bolha-ia">
                    <p>Oi! Me conte como é o curso: nome, valor, parcelas, quando começa, dias, horário, vagas… Pode ser tudo numa frase. O que faltar eu pergunto, e só crio depois que você confirmar o resumo.</p>
                  </div>
                </div>

                <template v-for="(m, i) in mensagens" :key="i">
                  <div v-if="m.role === 'user'" class="flex justify-end">
                    <div class="bolha bolha-pessoa whitespace-pre-wrap break-words">{{ m.content }}</div>
                  </div>
                  <div v-else class="flex items-end gap-2">
                    <span class="avatar" aria-hidden="true"><i class="fa-solid fa-wand-magic-sparkles" /></span>
                    <div v-if="m.erro" class="bolha border border-rose-500/25 bg-rose-500/10 text-rose-800 dark:text-rose-200" role="alert">
                      <p><i class="fa-solid fa-triangle-exclamation mr-1 text-xs" aria-hidden="true" />{{ m.content }}</p>
                      <button
                        v-if="i === mensagens.length - 1 && !pensando"
                        type="button"
                        class="mt-1.5 inline-flex items-center gap-1.5 text-xs underline underline-offset-2"
                        @click="responder"
                      >
                        <i class="fa-solid fa-rotate-right text-[10px]" aria-hidden="true" /> Tentar de novo
                      </button>
                    </div>
                    <!-- eslint-disable-next-line vue/no-v-html -- texto escapado em htmlDoChat -->
                    <div v-else class="bolha bolha-ia texto-chat break-words" v-html="htmlDoChat(m.content)" />
                  </div>
                </template>

                <!-- Pensando -->
                <div v-if="pensando" class="flex items-end gap-2" role="status">
                  <span class="avatar" aria-hidden="true"><i class="fa-solid fa-wand-magic-sparkles" /></span>
                  <div class="bolha bolha-ia flex items-center gap-2 text-muted-foreground">
                    <span class="flex h-5 items-center gap-1" aria-hidden="true">
                      <span class="ponto" /><span class="ponto [animation-delay:150ms]" /><span class="ponto [animation-delay:300ms]" />
                    </span>
                    <span class="text-[13px]">Pensando…</span>
                  </div>
                </div>

                <!-- Curso criado -->
                <div v-if="criado" class="ml-9 max-w-md rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                  <p class="flex items-center gap-2 text-sm text-emerald-800 dark:text-emerald-200">
                    <i class="fa-solid fa-circle-check" aria-hidden="true" /> Curso criado
                  </p>
                  <p class="mt-0.5 break-words text-xs text-muted-foreground">{{ criado.nome }} já está na lista de cursos.</p>
                  <div class="mt-3 flex flex-wrap gap-2">
                    <AppButton size="sm" @click="emit('abrir', criado)">
                      <i class="fa-solid fa-pen text-xs" aria-hidden="true" /> Abrir para editar
                    </AppButton>
                    <AppButton size="sm" variant="outline" @click="recomecar">
                      <i class="fa-solid fa-plus text-xs" aria-hidden="true" /> Criar outro curso
                    </AppButton>
                  </div>
                </div>
              </div>

              <!-- Sugestões (antes da primeira mensagem) -->
              <div v-if="!comecou" class="flex flex-wrap gap-1.5 px-4 pb-3 sm:px-5">
                <button
                  v-for="s in SUGESTOES"
                  :key="s"
                  type="button"
                  class="rounded-full border border-violet-500/25 bg-violet-500/[0.06] px-3 py-1.5 text-left text-[13px] text-violet-800 transition-[background-color,transform] hover:bg-violet-500/[0.12] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-200"
                  :disabled="pensando"
                  @click="mandar(s)"
                >
                  {{ s }}
                </button>
              </div>

              <!-- Mensagem -->
              <form class="shrink-0 border-t border-border px-4 py-3 sm:px-5" @submit.prevent="mandar()">
                <p v-if="cheia && !criado" class="mb-2 text-xs text-amber-700 dark:text-amber-300">
                  A conversa ficou longa. Clique em Recomeçar para continuar.
                </p>
                <div
                  class="flex items-end gap-2 rounded-2xl border border-border bg-background px-3 py-2 transition-[border-color,box-shadow] focus-within:border-violet-500 focus-within:ring-2 focus-within:ring-violet-500/20"
                  :class="{ 'opacity-60': !podeEscrever }"
                >
                  <label :for="idCampo" class="sr-only">Mensagem para o assistente</label>
                  <textarea
                    :id="idCampo"
                    ref="campo"
                    v-model="texto"
                    rows="1"
                    :maxlength="MAX_TEXTO"
                    :disabled="!podeEscrever"
                    :placeholder="criado ? 'Curso criado. Use “Criar outro curso” para começar de novo.' : 'Descreva o curso ou responda…'"
                    enterkeyhint="send"
                    class="max-h-[160px] min-h-[24px] flex-1 resize-none bg-transparent py-0.5 text-sm leading-6 text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
                    @input="ajustarAltura"
                    @keydown="aoTeclar"
                  />
                  <button
                    type="submit"
                    class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white transition-[background-color,transform,opacity] hover:bg-violet-700 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:opacity-40"
                    :disabled="pensando || !texto.trim() || !podeEscrever"
                    aria-label="Enviar mensagem"
                  >
                    <i class="fa-solid fa-arrow-up text-sm" aria-hidden="true" />
                  </button>
                </div>
                <p class="mt-1.5 flex justify-between gap-3 text-[11px] text-muted-foreground">
                  <span><kbd class="font-sans">Enter</kbd> envia · <kbd class="font-sans">Shift+Enter</kbd> quebra a linha</span>
                  <span v-if="texto.length > MAX_TEXTO - 300" class="tabular-nums">{{ texto.length }}/{{ MAX_TEXTO }}</span>
                </p>
              </form>
            </div>
          </div>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.avatar {
  margin-bottom: 0.125rem;
  display: flex;
  height: 1.75rem;
  width: 1.75rem;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  background: linear-gradient(135deg, rgb(124 58 237), rgb(192 38 211));
  color: white;
  font-size: 11px;
}
.bolha {
  max-width: min(85%, 42rem);
  border-radius: 1.1rem;
  padding: 0.55rem 0.85rem;
  font-size: 0.875rem;
  line-height: 1.5;
}
.bolha-ia {
  border-bottom-left-radius: 0.35rem;
  background: hsl(var(--muted));
  color: hsl(var(--foreground));
}
.bolha-pessoa {
  border-bottom-right-radius: 0.35rem;
  background: rgb(124 58 237);
  color: white;
}
.texto-chat :deep(p + p),
.texto-chat :deep(p + ul),
.texto-chat :deep(ul + p) {
  margin-top: 0.5rem;
}
.texto-chat :deep(ul) {
  list-style: disc;
  padding-left: 1.1rem;
}
.texto-chat :deep(li + li) {
  margin-top: 0.15rem;
}
.texto-chat :deep(a) {
  color: rgb(109 40 217);
  text-decoration: underline;
  text-underline-offset: 2px;
  word-break: break-word;
}
:global(.dark) .texto-chat :deep(a) {
  color: rgb(196 181 253);
}
.texto-chat :deep(strong) {
  font-weight: 500;
}
.ponto {
  height: 6px;
  width: 6px;
  border-radius: 9999px;
  background: currentColor;
  opacity: 0.45;
  animation: pulsar 1s ease-in-out infinite;
}
@keyframes pulsar {
  0%, 100% { opacity: 0.25; transform: translateY(0); }
  50% { opacity: 0.8; transform: translateY(-2px); }
}

/* Gaveta: o fundo aparece e o painel desliza da direita. */
.gaveta-enter-active,
.gaveta-leave-active {
  transition: opacity 0.2s ease;
}
.gaveta-enter-active .painel,
.gaveta-leave-active .painel {
  transition: transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.gaveta-enter-from,
.gaveta-leave-to {
  opacity: 0;
}
.gaveta-enter-from .painel,
.gaveta-leave-to .painel {
  transform: translateX(2.5rem);
}
@media (prefers-reduced-motion: reduce) {
  .ponto { animation: none; }
  .gaveta-enter-active .painel,
  .gaveta-leave-active .painel { transition: none; }
}
</style>
