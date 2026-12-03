<script setup lang="ts">
// Palestras do painel: números do topo (concluídas e desistências abrem a
// lista de quem), busca pelo nome, lista (próximas, já aconteceram ou todas)
// em cartões compactos com data, situação, link para copiar e números.
// Criar (em branco ou com IA), ver (olho), editar, encerrar/reabrir as
// inscrições e excluir.
// ?nova=1 (botão "Nova palestra" de Cursos) abre o cadastro em branco; a
// palestra montada pela IA (gaveta "Criar com IA") abre o cadastro preenchido.
definePageMeta({ layout: 'painel', middleware: 'equipe' })
useHead({ title: 'Palestras' })

const supabase = useSupabase()
const rota = useRoute()
const router = useRouter()

const palestras = ref<PalestraPainel[]>([])
const carregando = ref(true)
const erro = ref('')
const aviso = ref('')
let esperaAviso: ReturnType<typeof setTimeout> | undefined

function avisar(texto: string) {
  aviso.value = texto
  clearTimeout(esperaAviso)
  esperaAviso = setTimeout(() => { aviso.value = '' }, 5000)
}
onBeforeUnmount(() => clearTimeout(esperaAviso))

/** Atualizando pelo botão: a lista fica na tela, só o ícone gira. */
const atualizando = ref(false)
const atualizadoEm = ref<Date | null>(null)

async function carregar(silencioso = false) {
  if (silencioso) atualizando.value = true
  else carregando.value = true
  erro.value = ''
  const { data, error } = await supabase.from('academy_palestras_painel').select('*').order('data_hora', { ascending: true })
  carregando.value = false
  atualizando.value = false
  if (error) {
    erro.value = 'Não foi possível carregar as palestras. Tente de novo.'
    return
  }
  palestras.value = (data ?? []) as PalestraPainel[]
  agora.value = Date.now()
  atualizadoEm.value = new Date()
}

const textoAtualizado = computed(() => (atualizadoEm.value
  ? `Atualizado às ${atualizadoEm.value.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
  : 'Atualizar'))

// ---- Filtro ----------------------------------------------------------------------------
type Filtro = 'proximas' | 'passadas' | 'todas'
const FILTROS: { valor: Filtro, rotulo: string }[] = [
  { valor: 'proximas', rotulo: 'Próximas' },
  { valor: 'passadas', rotulo: 'Já aconteceram' },
  { valor: 'todas', rotulo: 'Todas' }
]
const filtro = ref<Filtro>('proximas')
const agora = ref(Date.now())
/** Busca pelo nome da palestra (também acha pelo palestrante e pelo local). */
const busca = ref('')
const termo = computed(() => chaveDeBusca(busca.value))
const casaBusca = (p: PalestraPainel) => !termo.value || chaveDeBusca(`${p.titulo} ${p.palestrante ?? ''} ${p.local ?? ''}`).includes(termo.value)

const jaAconteceu = (p: PalestraPainel) => fimDaPalestra(p).getTime() <= agora.value
const proximas = computed(() => palestras.value.filter(p => !jaAconteceu(p) && casaBusca(p)))
const passadas = computed(() => palestras.value.filter(p => jaAconteceu(p) && casaBusca(p)).reverse())
const visiveis = computed(() => (filtro.value === 'proximas' ? proximas.value : filtro.value === 'passadas' ? passadas.value : [...proximas.value, ...passadas.value]))
const contagem = (f: Filtro) => (f === 'proximas' ? proximas.value.length : f === 'passadas' ? passadas.value.length : proximas.value.length + passadas.value.length)

// ---- Números (clique: quem se inscreveu ou desistiu) -----------------------------------------
const inscritosAberto = ref(false)
const inscritosEstado = ref<'concluida' | 'desistiu'>('concluida')
function verInscritos(estado: 'concluida' | 'desistiu') {
  inscritosEstado.value = estado
  inscritosAberto.value = true
}

const numeros = computed(() => ({
  proximas: palestras.value.filter(p => !jaAconteceu(p)).length,
  concluidas: palestras.value.reduce((s, p) => s + p.concluidas, 0),
  desistiram: palestras.value.reduce((s, p) => s + p.desistiram, 0),
  presentes: palestras.value.reduce((s, p) => s + p.presentes, 0)
}))

const situacao = (p: PalestraPainel) => SITUACAO_PALESTRA_PAINEL[situacaoDaPalestra(p, p.concluidas, new Date(agora.value))]

/** 0 a 100: vagas ocupadas (null sem limite). */
function ocupacao(p: PalestraPainel): number | null {
  return p.vagas ? Math.min(100, Math.round((p.concluidas / p.vagas) * 100)) : null
}

// ---- Cadastro ----------------------------------------------------------------------------
const editorAberto = ref(false)
const editando = ref<Palestra | null>(null)
const rascunho = ref<RascunhoPalestra | null>(null)

function nova() {
  editando.value = null
  rascunho.value = null
  editorAberto.value = true
}

function editar(p: Palestra) {
  editando.value = p
  rascunho.value = null
  editorAberto.value = true
}

function aoSalvar(p: Palestra) {
  const criada = !palestras.value.some(x => x.id === p.id)
  avisar(criada ? `Palestra “${p.titulo}” criada. Copie o link no cartão para divulgar.` : 'Alterações salvas.')
  if (criada) filtro.value = fimDaPalestra(p).getTime() <= Date.now() ? 'passadas' : 'proximas'
  void carregar()
}

// Palestra montada pela IA (gaveta "Criar com IA"): abre o cadastro preenchido.
const rascunhoIA = useState<RascunhoPalestra | null>('palestra-rascunho-ia', () => null)
watch(rascunhoIA, (r) => {
  if (!r) return
  editando.value = null
  rascunho.value = r
  editorAberto.value = true
  rascunhoIA.value = null
}, { immediate: true })

const iaAberto = ref(false)

// ---- Encerrar / reabrir as inscrições ---------------------------------------------------------
// Encerrada: o link mostra "Inscrições encerradas" e oferece a próxima
// palestra com inscrições abertas (se houver).
const mudando = ref(new Set<string>())
// Oculta: some do site e o link também não inscreve.
async function mudar(p: PalestraPainel, campo: 'ativo' | 'oculto', valor: boolean) {
  const antes = p[campo]
  p[campo] = valor
  mudando.value = new Set(mudando.value).add(p.id)
  const { error } = await supabase.from('academy_palestras').update({ [campo]: valor, atualizado_em: new Date().toISOString() }).eq('id', p.id)
  const resto = new Set(mudando.value)
  resto.delete(p.id)
  mudando.value = resto
  if (error) {
    p[campo] = antes
    avisar('Não foi possível mudar agora. Tente de novo.')
    return
  }
  if (campo === 'ativo') {
    avisar(valor
      ? `Inscrições reabertas em “${p.titulo}”.`
      : `Inscrições encerradas em “${p.titulo}”. Ela continua no site com o aviso, sem aceitar inscrição.`)
  } else {
    avisar(valor ? `“${p.titulo}” saiu do site.` : `“${p.titulo}” voltou a aparecer no site.`)
  }
}

// ---- Excluir ------------------------------------------------------------------------------
const removendo = ref<PalestraPainel | null>(null)
const removendoAberto = computed({
  get: () => removendo.value !== null,
  set: (aberto) => { if (!aberto && !excluindo.value) removendo.value = null }
})
const excluindo = ref(false)
const erroExclusao = ref('')

function pedirExclusao(p: PalestraPainel) {
  erroExclusao.value = ''
  removendo.value = p
}

async function excluir() {
  const p = removendo.value
  if (!p) return
  excluindo.value = true
  erroExclusao.value = ''
  const { error, count } = await supabase.from('academy_palestras').delete({ count: 'exact' }).eq('id', p.id)
  excluindo.value = false
  if (error || !count) {
    erroExclusao.value = 'Não foi possível excluir. Tente de novo.'
    return
  }
  palestras.value = palestras.value.filter(x => x.id !== p.id)
  removendo.value = null
  avisar(`Palestra “${p.titulo}” excluída.`)
}

// ---- Abrir ---------------------------------------------------------------------------------
let relogio: ReturnType<typeof setInterval> | undefined
onMounted(async () => {
  relogio = setInterval(() => { agora.value = Date.now() }, 60_000)
  if (rota.query.nova) {
    nova()
    void router.replace({ query: {} })
  }
  await carregar()
  // Sem nenhuma próxima, mostra as que já aconteceram.
  if (!proximas.value.length && passadas.value.length) filtro.value = 'passadas'
})
onBeforeUnmount(() => clearInterval(relogio))

const BOTAO_ICONE = 'flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50'
/** "Criar com IA": mesmo tamanho do AppButton, com o destaque violeta/fúcsia da IA. */
const BOTAO_IA = 'inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-violet-500/30 bg-gradient-to-r from-violet-500/[0.08] to-fuchsia-500/[0.08] px-4 text-sm font-normal text-violet-800 transition-colors hover:border-violet-500/50 hover:from-violet-500/15 hover:to-fuchsia-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-violet-200'
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold">Palestras</h1>
        <p class="mt-1 text-sm text-muted-foreground">
          Inscrição com nome e WhatsApp no primeiro passo, ingresso com QR Code no fim e quem concluiu ou desistiu.
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          :disabled="carregando || atualizando"
          :aria-label="`Atualizar as palestras. ${textoAtualizado}`"
          :title="textoAtualizado"
          @click="carregar(true)"
        >
          <i class="fa-solid fa-rotate-right text-sm" :class="{ 'motion-safe:animate-spin': atualizando }" aria-hidden="true" />
        </button>
        <button type="button" :class="BOTAO_IA" @click="iaAberto = true">
          <i class="fa-regular fa-comment-dots text-[13px] text-violet-600 dark:text-violet-300" aria-hidden="true" /> Criar com IA
        </button>
        <AppButton @click="nova">
          <i class="fa-solid fa-plus text-xs" aria-hidden="true" /> Nova palestra
        </AppButton>
      </div>
    </div>

    <!-- Números -->
    <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <PainelKpi rotulo="Próximas palestras" icone="fa-calendar-days" tom="violeta" :valor="String(numeros.proximas)" detalhe="ainda vão acontecer" :carregando="carregando" />
      <PainelKpi
        rotulo="Inscrições concluídas"
        icone="fa-ticket"
        tom="esmeralda"
        :valor="String(numeros.concluidas)"
        detalhe="com ingresso · ver quem"
        :carregando="carregando"
        botao
        dica="Ver quem se inscreveu e em qual palestra"
        @abrir="verInscritos('concluida')"
      />
      <PainelKpi
        rotulo="Começaram e desistiram"
        icone="fa-person-walking-arrow-right"
        tom="ambar"
        :valor="String(numeros.desistiram)"
        detalhe="nome e WhatsApp, sem concluir · ver quem"
        :carregando="carregando"
        botao
        dica="Ver quem começou a inscrição e não terminou"
        @abrir="verInscritos('desistiu')"
      />
      <PainelKpi rotulo="Compareceram" icone="fa-user-check" tom="azul" :valor="String(numeros.presentes)" detalhe="QR Code lido na entrada" :carregando="carregando" />
    </div>

    <p v-if="erro" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
      {{ erro }}
      <button type="button" class="ml-2 underline" @click="carregar()">Tentar de novo</button>
    </p>
    <p v-if="aviso" role="status" class="rounded-xl bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-800 dark:text-emerald-200">
      <i class="fa-solid fa-check mr-1 text-xs" aria-hidden="true" /> {{ aviso }}
    </p>

    <!-- Filtro e busca -->
    <div v-if="!carregando && palestras.length" class="flex flex-wrap items-center justify-between gap-3">
    <div role="tablist" aria-label="Quais palestras mostrar" class="inline-flex rounded-xl border border-border bg-card/80 p-1">
      <button
        v-for="f in FILTROS"
        :key="f.valor"
        type="button"
        role="tab"
        :aria-selected="filtro === f.valor"
        class="inline-flex h-8 items-center gap-2 rounded-lg px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
        :class="filtro === f.valor ? 'bg-violet-500/10 text-violet-800 dark:text-violet-100' : 'text-muted-foreground hover:text-foreground'"
        @click="filtro = f.valor"
      >
        {{ f.rotulo }}
        <span class="rounded-full bg-muted px-1.5 text-[11px] tabular-nums">{{ contagem(f.valor) }}</span>
      </button>
    </div>
    <div class="relative w-full sm:w-80">
      <i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground" aria-hidden="true" />
      <label for="busca-palestra" class="sr-only">Buscar palestra pelo nome</label>
      <input
        id="busca-palestra"
        v-model="busca"
        type="search"
        placeholder="Buscar palestra pelo nome"
        class="h-10 w-full rounded-lg border border-border bg-card pl-8 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
      >
    </div>
    </div>

    <!-- Carregando -->
    <div v-if="carregando" class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      <div v-for="n in 3" :key="n" class="h-60 rounded-2xl bg-muted motion-safe:animate-pulse" />
    </div>

    <!-- Nenhuma -->
    <div v-else-if="!palestras.length && !erro" class="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
      <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-violet-600 dark:text-violet-300">
        <i class="fa-solid fa-microphone-lines text-xl" aria-hidden="true" />
      </span>
      <h2 class="mt-4 text-[15px] font-medium">Crie a primeira palestra</h2>
      <p class="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
        Escolha data, hora, local e o que perguntar. Cada palestra ganha um link curto; quem se inscreve recebe um ingresso com QR Code.
      </p>
      <div class="mt-6 flex flex-wrap justify-center gap-2">
        <button type="button" :class="BOTAO_IA" @click="iaAberto = true">
          <i class="fa-regular fa-comment-dots text-[13px] text-violet-600 dark:text-violet-300" aria-hidden="true" /> Criar com IA
        </button>
        <AppButton @click="nova">Cadastrar palestra</AppButton>
      </div>
    </div>

    <div v-else-if="!visiveis.length && !erro" class="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
      <template v-if="termo">
        Nenhuma palestra com “{{ busca }}”{{ filtro === 'todas' ? '' : ' nesta aba' }}.
        <button type="button" class="ml-1 text-violet-700 underline underline-offset-2 dark:text-violet-300" @click="busca = ''">Limpar busca</button>
      </template>
      <template v-else>
        {{ filtro === 'proximas' ? 'Nenhuma palestra marcada para os próximos dias.' : 'Nenhuma palestra aconteceu ainda.' }}
      </template>
    </div>

    <!-- Lista (cartões compactos: cabem várias palestras na tela) -->
    <div v-else class="grid items-stretch gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      <article v-for="p in visiveis" :key="p.id" class="cartao-palestra flex flex-col" :class="{ apagada: jaAconteceu(p) || p.oculto }">
        <span class="faixa" aria-hidden="true" :style="{ backgroundImage: `linear-gradient(90deg, ${p.aparencia.cor || '#7c3aed'}, ${p.aparencia.cor2 || p.aparencia.cor || '#d946ef'})` }" />
        <div class="relative flex-1 px-4 pb-3 pt-3.5">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <NuxtLink :to="`/painel/palestras/${p.id}`" class="block rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
                <h2 class="truncate text-[15px] font-medium leading-snug hover:text-violet-700 dark:hover:text-violet-300" :title="p.titulo">{{ p.titulo }}</h2>
              </NuxtLink>
              <p class="mt-0.5 truncate text-xs text-muted-foreground">
                <i class="fa-regular fa-calendar mr-1 text-[10px] text-violet-600 dark:text-violet-300" aria-hidden="true" />{{ diaDaPalestra(p.data_hora, true) }} · {{ horarioDaPalestra(p) }}
              </p>
              <p v-if="p.local || p.endereco || p.palestrante" class="mt-0.5 truncate text-xs text-muted-foreground" :title="[p.local || p.endereco, p.palestrante && `com ${p.palestrante}`].filter(Boolean).join(' · ')">
                <i class="fa-solid fa-location-dot mr-1 text-[10px]" aria-hidden="true" />{{ [p.local || p.endereco, p.palestrante && `com ${p.palestrante}`].filter(Boolean).join(' · ') }}
              </p>
            </div>
            <div class="-mr-1.5 -mt-1 flex shrink-0">
              <NuxtLink :to="`/painel/palestras/${p.id}`" :class="BOTAO_ICONE" aria-label="Ver a palestra e os inscritos" title="Ver tudo (inscritos, entrada, respostas)">
                <i class="fa-solid fa-eye text-xs" aria-hidden="true" />
              </NuxtLink>
              <button type="button" :class="BOTAO_ICONE" aria-label="Editar palestra" title="Editar" @click="editar(p)">
                <i class="fa-solid fa-pen text-xs" aria-hidden="true" />
              </button>
              <button type="button" :class="[BOTAO_ICONE, 'hover:!text-red-600 dark:hover:!text-red-300']" aria-label="Excluir palestra" title="Excluir" @click="pedirExclusao(p)">
                <i class="fa-solid fa-trash text-xs" aria-hidden="true" />
              </button>
            </div>
          </div>

          <!-- Situação e números numa linha -->
          <div class="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
            <span class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px]" :class="situacao(p).classe">
              <span class="h-1.5 w-1.5 rounded-full" :class="situacao(p).ponto" aria-hidden="true" />
              {{ situacao(p).rotulo }}
            </span>
            <span
              class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]"
              :class="p.valor === null ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300'"
            >
              <i class="fa-solid text-[9px]" :class="p.valor === null ? 'fa-gift' : 'fa-ticket'" aria-hidden="true" />
              {{ p.valor === null ? 'Gratuita' : formatarMoeda(Number(p.valor)) }}
            </span>
            <span class="text-emerald-700 dark:text-emerald-300"><span class="font-medium tabular-nums">{{ p.concluidas }}</span> concluíram</span>
            <span class="text-amber-700 dark:text-amber-300"><span class="font-medium tabular-nums">{{ p.desistiram }}</span> desistiram</span>
            <span class="text-sky-700 dark:text-sky-300"><span class="font-medium tabular-nums">{{ p.presentes }}</span> {{ p.presentes === 1 ? 'compareceu' : 'compareceram' }}</span>
            <span v-if="p.iniciadas > p.desistiram" class="text-muted-foreground">
              <i class="fa-solid fa-pen mr-0.5 text-[9px]" aria-hidden="true" />{{ p.iniciadas - p.desistiram }} preenchendo
            </span>
            <span v-if="p.aguardando_pagamento" class="text-violet-700 dark:text-violet-300">
              <i class="fa-solid fa-hourglass-half mr-0.5 text-[9px]" aria-hidden="true" />{{ p.aguardando_pagamento }} sem pagar
            </span>
            <span v-if="p.pagas" class="text-muted-foreground">
              <i class="fa-solid fa-sack-dollar mr-0.5 text-[9px]" aria-hidden="true" />{{ formatarMoeda(Number(p.arrecadado)) }} recebidos
            </span>
          </div>
          <div v-if="ocupacao(p) !== null" class="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground">
            <div class="h-1 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" :aria-valuenow="ocupacao(p)!" aria-valuemin="0" aria-valuemax="100" :aria-label="`Vagas ocupadas: ${ocupacao(p)}%`">
              <div class="h-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500" :style="{ width: `${ocupacao(p)}%` }" />
            </div>
            <span class="tabular-nums">{{ p.concluidas }}/{{ p.vagas }} vagas</span>
          </div>
        </div>

        <!-- Chaves: inscrições (desligada = segue no site como "Inscrições encerradas") e site (desligada = some) -->
        <div v-if="!jaAconteceu(p)" class="relative flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/80 px-4 py-1.5">
          <PainelChaveSituacao
            :ligado="p.ativo"
            rotulo-ligado="Inscrições abertas"
            rotulo-desligado="Inscrições encerradas"
            :nome="`Inscrições abertas em ${p.titulo}`"
            :dica="p.ativo ? 'Desligue para encerrar as inscrições (a palestra continua no site)' : 'Ligue para voltar a aceitar inscrições'"
            :desabilitado="mudando.has(p.id)"
            @trocar="mudar(p, 'ativo', !p.ativo)"
          />
          <PainelChaveSituacao
            :ligado="!p.oculto"
            tom="violeta"
            rotulo-ligado="Visível no site"
            rotulo-desligado="Oculta do site"
            :nome="`${p.titulo} visível no site`"
            :dica="p.oculto ? 'Ligue para mostrar no site' : 'Desligue para tirar do site (ninguém se inscreve pelo link)'"
            :desabilitado="mudando.has(p.id)"
            @trocar="mudar(p, 'oculto', !p.oculto)"
          />
        </div>

        <!-- Rodapé: link -->
        <div class="relative flex items-center justify-between gap-2 border-t border-border/80 bg-muted/30 px-4 py-1.5">
          <PainelFormulariosLinkCurto :codigo="p.codigo" :ativo="p.ativo && !p.oculto" rota="p" class="min-w-0" />
        </div>
      </article>
    </div>

    <PainelPalestrasInscritos v-model="inscritosAberto" :estado="inscritosEstado" />

    <PainelPalestrasEditor v-model="editorAberto" :palestra="editando" :rascunho="rascunho" @salvo="aoSalvar" />
    <!-- Na gaveta dá para trocar para Curso: o curso criado abre na página Cursos. -->
    <PainelCursosAssistente v-model="iaAberto" modo-inicial="palestra" @abrir="navigateTo('/painel/cursos')" />

    <AppModal v-model="removendoAberto" titulo="Excluir palestra" :travado="excluindo">
      <div v-if="removendo" class="space-y-3 text-sm">
        <p>Excluir <strong class="font-medium">{{ removendo.titulo }}</strong>?</p>
        <ul class="list-disc space-y-1 pl-5 text-muted-foreground">
          <li>O link de inscrição para de funcionar.</li>
          <li v-if="removendo.concluidas + removendo.iniciadas">
            As {{ removendo.concluidas + removendo.iniciadas }} inscrições (e os ingressos) também são apagadas.
          </li>
          <li>Para só parar as inscrições, use “Encerrar inscrições” no cartão.</li>
        </ul>
        <p class="text-muted-foreground">Não dá para desfazer.</p>
        <p v-if="erroExclusao" role="alert" class="text-red-600 dark:text-red-300">{{ erroExclusao }}</p>
      </div>
      <template #rodape>
        <AppButton variant="ghost" :disabled="excluindo" @click="removendo = null">Cancelar</AppButton>
        <AppButton variant="destructive" :loading="excluindo" @click="excluir">Excluir palestra</AppButton>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
/* Cartão da palestra: o mesmo estilo dos cursos, com a faixa na cor da palestra. */
.cartao-palestra {
  position: relative;
  overflow: hidden;
  border-radius: 1rem;
  border: 1px solid hsl(var(--border));
  background-color: hsl(var(--card));
  background-image:
    radial-gradient(120% 90% at 0% 0%, rgb(139 92 246 / 0.07), transparent 55%),
    radial-gradient(90% 80% at 100% 100%, rgb(217 70 239 / 0.05), transparent 60%);
  box-shadow:
    0 1px 2px rgb(15 23 42 / 0.05),
    0 8px 16px -8px rgb(15 23 42 / 0.10),
    0 18px 36px -18px rgb(76 29 149 / 0.28);
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
}
.cartao-palestra:hover {
  border-color: rgb(139 92 246 / 0.35);
}
@media (prefers-reduced-motion: no-preference) {
  .cartao-palestra:hover {
    transform: translateY(-2px);
  }
}
.faixa {
  position: absolute;
  inset: 0 0 auto 0;
  height: 3px;
}
.cartao-palestra.apagada {
  background-image: none;
}
.cartao-palestra.apagada .faixa {
  opacity: 0.35;
}
:global(.dark) .cartao-palestra {
  background-image:
    radial-gradient(120% 90% at 0% 0%, rgb(139 92 246 / 0.14), transparent 55%),
    radial-gradient(90% 80% at 100% 100%, rgb(217 70 239 / 0.08), transparent 60%);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.04),
    0 18px 36px -20px rgb(0 0 0 / 0.85);
}
:global(.dark) .cartao-palestra.apagada {
  background-image: none;
}
</style>
