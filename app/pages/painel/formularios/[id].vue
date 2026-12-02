<script setup lang="ts">
import { origemDosFormularios } from '~/components/painel/formularios/LinkCurto.vue'
import {
  ERROS_DE_FALTA, errosDoRascunho, paraRascunho, rascunhoParaBanco, rascunhoVazio, previaDoRascunho
} from '~/components/painel/formularios/EditorTextos.vue'
import type { CampoRascunho, ErrosRascunho, Rascunho } from '~/components/painel/formularios/EditorTextos.vue'

// Um formulário: Editor (campos com prévia ao lado, aparência, link curto,
// "Ajustar com IA"), Respostas (leads) e Métricas (dashboard + resumo da IA).
definePageMeta({ layout: 'painel', middleware: 'equipe' })

interface GeradoIA {
  nome: string
  titulo: string
  descricao: string | null
  campos: CampoFormulario[]
  aparencia: AparenciaFormulario
  explicacao: string
}
type Aba = 'editor' | 'respostas' | 'metricas'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ABAS: { valor: Aba, titulo: string, icone: string }[] = [
  { valor: 'editor', titulo: 'Editor', icone: 'fa-pen-ruler' },
  { valor: 'respostas', titulo: 'Respostas', icone: 'fa-inbox' },
  { valor: 'metricas', titulo: 'Métricas', icone: 'fa-chart-simple' }
]

const supabase = useSupabase()
const { enviar } = useApiPainel()
const rota = useRoute()
const router = useRouter()
const id = computed(() => String(rota.params.id ?? ''))

// ---- Abas (na URL: ?aba=respostas) -------------------------------------------
const aba = computed<Aba>({
  get: () => (ABAS.some(a => a.valor === rota.query.aba) ? rota.query.aba as Aba : 'editor'),
  set: (valor) => { router.replace({ query: { ...rota.query, aba: valor === 'editor' ? undefined : valor } }) }
})
// Respostas e Métricas só carregam na primeira visita e ficam montadas.
const visitadas = ref(new Set<Aba>([aba.value]))
watch(aba, (valor) => { visitadas.value = new Set(visitadas.value).add(valor) })

// ---- Carregar -------------------------------------------------------------------
const formulario = ref<Formulario | null>(null)
/** O que está na tela (só vai para o banco ao salvar). Vazio até carregar. */
const rascunho = ref<Rascunho>(rascunhoVazio())
const carregando = ref(true)
const erroCarregar = ref('')
const naoEncontrado = ref(false)

useHead({ title: () => formulario.value?.nome ?? 'Formulário' })

async function carregar() {
  carregando.value = true
  erroCarregar.value = ''
  naoEncontrado.value = false
  if (!UUID.test(id.value)) {
    carregando.value = false
    naoEncontrado.value = true
    return
  }
  const { data, error } = await supabase.from('academy_formularios').select('*').eq('id', id.value).maybeSingle()
  carregando.value = false
  if (error) {
    erroCarregar.value = 'Não foi possível carregar o formulário. Tente de novo.'
    return
  }
  if (!data) {
    naoEncontrado.value = true
    return
  }
  formulario.value = data as Formulario
  rascunho.value = paraRascunho(formulario.value)
}
onMounted(carregar)

// ---- O que vai para o banco ------------------------------------------------------
const idsSalvos = computed(() => new Set((formulario.value?.campos ?? []).map(c => c.id)))

/** Rascunho no formato do banco, com o link curto (ids salvos não mudam). */
function dadosParaSalvar(r: Rascunho, salvos: Set<string>) {
  return { ...rascunhoParaBanco(r, salvos), codigo: r.codigo.trim().toLowerCase() }
}

const sujo = computed(() => {
  if (!formulario.value || !rascunho.value) return false
  const salvos = idsSalvos.value
  return JSON.stringify(dadosParaSalvar(rascunho.value, salvos)) !== JSON.stringify(dadosParaSalvar(paraRascunho(formulario.value), salvos))
})

// ---- Conferência ---------------------------------------------------------------
const tentouSalvar = ref(false)
const erroCodigoBanco = ref('')
watch(() => rascunho.value?.codigo, () => { erroCodigoBanco.value = '' })

const errosEditor = computed(() => errosDoRascunho(rascunho.value, { codigo: true }))
const temErros = computed(() => Object.keys(errosEditor.value).length > 0)
/** Erros de "falta preencher" só aparecem depois de tentar salvar. */
function erroDe(campo: CampoRascunho) {
  if (campo === 'codigo' && erroCodigoBanco.value) return erroCodigoBanco.value
  const texto = errosEditor.value[campo]
  if (!texto) return undefined
  return tentouSalvar.value || !ERROS_DE_FALTA.includes(campo) ? texto : undefined
}
const errosVisiveis = computed<ErrosRascunho>(() => {
  const saida: ErrosRascunho = {}
  for (const campo of Object.keys(errosEditor.value) as CampoRascunho[]) {
    const texto = erroDe(campo)
    if (texto) saida[campo] = texto
  }
  return saida
})

// ---- Salvar / descartar ---------------------------------------------------------
const salvando = ref(false)
const erroSalvar = ref('')
const avisoSalvo = ref(false)
let tempoSalvo: ReturnType<typeof setTimeout> | undefined

async function salvar() {
  const f = formulario.value
  const r = rascunho.value
  if (!f || !r || salvando.value) return
  tentouSalvar.value = true
  erroSalvar.value = ''
  if (temErros.value) {
    erroSalvar.value = 'Confira os campos marcados antes de salvar.'
    if (aba.value !== 'editor') aba.value = 'editor'
    return
  }
  salvando.value = true
  const { data, error } = await supabase
    .from('academy_formularios')
    .update({ ...dadosParaSalvar(r, idsSalvos.value), atualizado_em: new Date().toISOString() })
    .eq('id', f.id)
    .select('*')
    .single()
  salvando.value = false
  if (error || !data) {
    if (error?.code === '23505') {
      erroCodigoBanco.value = 'Este link já está em uso por outro formulário. Escolha outro.'
      erroSalvar.value = 'O link curto já está em uso. Troque o código e salve de novo.'
    } else {
      erroSalvar.value = 'Não foi possível salvar. Tente de novo.'
    }
    return
  }
  formulario.value = data as Formulario
  rascunho.value = paraRascunho(formulario.value)
  tentouSalvar.value = false
  antesIa.value = null
  explicacaoIa.value = ''
  avisoSalvo.value = true
  clearTimeout(tempoSalvo)
  tempoSalvo = setTimeout(() => { avisoSalvo.value = false }, 3000)
}

function descartar() {
  if (!formulario.value) return
  rascunho.value = paraRascunho(formulario.value)
  tentouSalvar.value = false
  erroSalvar.value = ''
  antesIa.value = null
  explicacaoIa.value = ''
}

// Sair com alterações sem salvar: pergunta no modal da casa (e no navegador, ao fechar a aba).
const sairAberto = ref(false)
let destinoPendente = ''
let liberado = false
onBeforeRouteLeave((para) => {
  if (!sujo.value || liberado) return true
  destinoPendente = para.fullPath
  sairAberto.value = true
  return false
})
function sairSemSalvar() {
  liberado = true
  sairAberto.value = false
  navigateTo(destinoPendente || '/painel/formularios')
}
function aoFecharAba(e: BeforeUnloadEvent) {
  if (!sujo.value) return
  e.preventDefault()
  e.returnValue = ''
}
onMounted(() => window.addEventListener('beforeunload', aoFecharAba))
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', aoFecharAba)
  clearTimeout(tempoSalvo)
})

// ---- Ligar / desligar (salva na hora) ---------------------------------------------
const mudandoAtivo = ref(false)
const erroAtivo = ref('')
async function mudarAtivo(ativo: boolean) {
  const f = formulario.value
  if (!f) return
  const antes = f.ativo
  f.ativo = ativo
  mudandoAtivo.value = true
  erroAtivo.value = ''
  const { error } = await supabase.from('academy_formularios').update({ ativo }).eq('id', f.id)
  mudandoAtivo.value = false
  if (error) {
    f.ativo = antes
    erroAtivo.value = 'Não foi possível mudar agora.'
  }
}

// ---- Ajustar com IA --------------------------------------------------------------
const pedidoIa = ref('')
const ajustando = ref(false)
const erroIa = ref('')
const explicacaoIa = ref('')
const antesIa = ref<Rascunho | null>(null)
const progressoAjuste = useProgressoIA()
const progressoAjusteAtivo = progressoAjuste.ativo
const progressoAjustePct = progressoAjuste.porcentagem

async function ajustarComIa() {
  const r = rascunho.value
  const texto = pedidoIa.value.trim()
  if (!r) return
  if (texto.length < 3) {
    erroIa.value = 'Escreva o que você quer mudar.'
    return
  }
  ajustando.value = true
  erroIa.value = ''
  progressoAjuste.iniciar()
  try {
    const gerado = await enviar<GeradoIA>('/api/ia/formulario', {
      pedido: texto,
      atual: {
        nome: r.nome,
        titulo: r.titulo,
        descricao: r.descricao || null,
        campos: normalizarCampos(r.campos),
        aparencia: normalizarAparencia({ ...r.aparencia })
      }
    })
    await progressoAjuste.concluir()
    antesIa.value = JSON.parse(JSON.stringify(r)) as Rascunho
    const novo = paraRascunho({ ...gerado, codigo: r.codigo })
    rascunho.value = novo
    explicacaoIa.value = gerado.explicacao || 'Pronto. Confira na prévia e salve se estiver bom.'
    pedidoIa.value = ''
  } catch (e) {
    progressoAjuste.cancelar()
    erroIa.value = mensagemDoErro(e, 'A IA não conseguiu ajustar agora. Tente de novo.')
  } finally {
    ajustando.value = false
  }
}

function desfazerIa() {
  if (!antesIa.value) return
  rascunho.value = antesIa.value
  antesIa.value = null
  explicacaoIa.value = ''
}

// ---- Link curto ------------------------------------------------------------------
const prefixoLink = computed(() => `${origemDosFormularios().replace(/^https?:\/\//, '')}/f/`)
function formatarCodigo(valor: string) {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 40)
}
function aoDigitarCodigo(evento: Event) {
  const alvo = evento.target as HTMLInputElement
  const valor = formatarCodigo(alvo.value)
  // Reescreve na hora: acento, espaço e maiúscula viram o formato do link.
  if (valor !== alvo.value) alvo.value = valor
  if (rascunho.value) rascunho.value.codigo = valor
}
const codigoMudou = computed(() => !!formulario.value && !!rascunho.value && rascunho.value.codigo !== formulario.value.codigo)

// ---- Prévia ------------------------------------------------------------------------
const dadosPrevia = computed(() => previaDoRascunho(rascunho.value))

// ---- Métricas: resumo da IA salvo no formulário ---------------------------------------
function aoGerarResumo(r: { insights: InsightsFormulario, em: string }) {
  if (!formulario.value) return
  formulario.value.insights = r.insights
  formulario.value.insights_em = r.em
}

// ---- Apagar o formulário ---------------------------------------------------------
const apagarAberto = ref(false)
const apagando = ref(false)
const erroApagar = ref('')
const respostasParaApagar = ref<number | null>(null)

async function pedirApagar() {
  erroApagar.value = ''
  respostasParaApagar.value = null
  apagarAberto.value = true
  const { count } = await supabase
    .from('academy_formulario_respostas')
    .select('id', { count: 'exact', head: true })
    .eq('formulario_id', id.value)
  respostasParaApagar.value = count ?? 0
}

async function confirmarApagar() {
  apagando.value = true
  erroApagar.value = ''
  const { error } = await supabase.from('academy_formularios').delete().eq('id', id.value)
  apagando.value = false
  if (error) {
    erroApagar.value = 'Não foi possível apagar. Tente de novo.'
    return
  }
  liberado = true
  apagarAberto.value = false
  await navigateTo('/painel/formularios')
}
</script>

<template>
  <div class="space-y-5">
    <!-- Carregando -->
    <div v-if="carregando" class="space-y-4">
      <div class="h-14 w-1/3 rounded-xl bg-muted motion-safe:animate-pulse" />
      <div class="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div class="h-96 rounded-2xl bg-muted motion-safe:animate-pulse" />
        <div class="hidden h-96 rounded-2xl bg-muted motion-safe:animate-pulse xl:block" />
      </div>
    </div>

    <!-- Não encontrado / erro -->
    <div v-else-if="naoEncontrado || erroCarregar" class="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
      <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-violet-600 dark:text-violet-300">
        <i class="fa-solid text-xl" :class="naoEncontrado ? 'fa-link-slash' : 'fa-triangle-exclamation'" aria-hidden="true" />
      </span>
      <p class="mt-4 text-sm text-muted-foreground">{{ naoEncontrado ? 'Formulário não encontrado. Ele pode ter sido apagado.' : erroCarregar }}</p>
      <div class="mt-5 flex justify-center gap-2">
        <AppButton v-if="erroCarregar" variant="outline" @click="carregar">Tentar de novo</AppButton>
        <AppButton variant="ghost" to="/painel/formularios">Voltar para Formulários</AppButton>
      </div>
    </div>

    <template v-else-if="formulario">
      <!-- Título -->
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <NuxtLink to="/painel/formularios" class="inline-flex items-center gap-1.5 rounded text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
            <i class="fa-solid fa-arrow-left text-[10px]" aria-hidden="true" /> Formulários
          </NuxtLink>
          <h1 class="mt-1 truncate text-xl font-semibold">{{ formulario.nome }}</h1>
          <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <PainelFormulariosLinkCurto :codigo="formulario.codigo" :ativo="formulario.ativo" class="max-w-full" />
            <span class="text-xs text-muted-foreground">Atualizado em {{ formatarDataHora(formulario.atualizado_em) }}</span>
          </div>
        </div>
        <div class="flex items-center gap-3 rounded-xl border border-border bg-card/80 px-3 py-2 shadow-sm">
          <span class="text-sm" :class="formulario.ativo ? 'text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground'">
            <i class="fa-solid mr-1 text-[10px]" :class="formulario.ativo ? 'fa-circle text-emerald-500' : 'fa-circle-pause'" aria-hidden="true" />
            {{ formulario.ativo ? 'Recebendo respostas' : 'Desligado' }}
          </span>
          <PainelInterruptor :model-value="formulario.ativo" rotulo="Formulário ligado" sem-rotulo :disabled="mudandoAtivo" @update:model-value="mudarAtivo" />
        </div>
      </div>
      <p v-if="erroAtivo" role="alert" class="text-sm text-rose-600 dark:text-rose-400">{{ erroAtivo }}</p>

      <!-- Abas + salvar (ficam presas no alto) -->
      <div class="sticky top-14 z-20 -mx-3 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-background/85 px-3 backdrop-blur-xl sm:-mx-6 sm:px-6 lg:top-16">
        <div class="flex gap-1" role="tablist" aria-label="Partes do formulário">
          <button
            v-for="a in ABAS"
            :key="a.valor"
            type="button"
            role="tab"
            :aria-selected="aba === a.valor"
            class="-mb-px inline-flex h-11 items-center gap-2 border-b-2 px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            :class="aba === a.valor ? 'border-violet-600 text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'"
            @click="aba = a.valor"
          >
            <i class="fa-solid text-[12px]" :class="a.icone" aria-hidden="true" />
            {{ a.titulo }}
            <span v-if="a.valor === 'editor' && sujo" class="h-1.5 w-1.5 rounded-full bg-amber-500" title="Alterações não salvas" aria-hidden="true" />
          </button>
        </div>
        <div v-if="sujo || avisoSalvo || salvando" class="flex items-center gap-2 py-1.5">
          <span v-if="avisoSalvo && !sujo" class="text-sm text-emerald-700 dark:text-emerald-300" role="status">
            <i class="fa-solid fa-check mr-1 text-xs" aria-hidden="true" />Alterações salvas
          </span>
          <template v-else>
            <span class="hidden text-xs text-amber-700 dark:text-amber-300 sm:inline">Alterações não salvas</span>
            <AppButton variant="ghost" size="sm" :disabled="salvando" @click="descartar">Descartar</AppButton>
            <AppButton size="sm" :loading="salvando" @click="salvar">
              <i v-if="!salvando" class="fa-solid fa-floppy-disk text-xs" aria-hidden="true" />
              Salvar
            </AppButton>
          </template>
        </div>
      </div>
      <p v-if="erroSalvar" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-red-600 dark:text-red-300">
        <i class="fa-solid fa-triangle-exclamation mr-1 text-xs" aria-hidden="true" /> {{ erroSalvar }}
      </p>

      <!-- ================= Editor ================= -->
      <div v-show="aba === 'editor'" role="tabpanel" aria-label="Editor" class="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px] 2xl:grid-cols-[minmax(0,1fr)_460px]">
        <div class="min-w-0 space-y-4">
          <div class="grid gap-4 2xl:grid-cols-2">
            <!-- Informações e link -->
            <section class="cartao-painel space-y-4 p-4 sm:p-5">
              <PainelSecaoTitulo icone="fa-circle-info" titulo="Informações" texto="O nome é só para a equipe; o título e a descrição a pessoa vê." />
              <PainelFormulariosEditorTextos v-model="rascunho" :erros="errosVisiveis" />
              <div>
                <label for="codigo-form" class="mb-1.5 block text-sm text-muted-foreground">Link curto</label>
                <div
                  class="flex h-11 items-center overflow-hidden rounded-lg border bg-secondary focus-within:ring-2"
                  :class="erroDe('codigo') ? 'border-destructive focus-within:ring-destructive/50' : 'border-border focus-within:ring-primary/50'"
                >
                  <span class="hidden h-full max-w-[55%] items-center truncate border-r border-border bg-muted/60 px-3 text-sm text-muted-foreground sm:flex">{{ prefixoLink }}</span>
                  <span class="flex h-full items-center pl-3 text-sm text-muted-foreground sm:hidden">/f/</span>
                  <input
                    id="codigo-form"
                    :value="rascunho.codigo"
                    maxlength="40"
                    spellcheck="false"
                    autocomplete="off"
                    autocapitalize="off"
                    class="h-full min-w-0 flex-1 bg-transparent px-2 text-sm focus-visible:outline-none sm:px-3"
                    :aria-invalid="erroDe('codigo') ? true : undefined"
                    aria-describedby="codigo-ajuda"
                    @input="aoDigitarCodigo"
                  >
                </div>
                <p v-if="erroDe('codigo')" class="mt-1.5 text-xs text-red-600 dark:text-red-400" role="alert">{{ erroDe('codigo') }}</p>
                <p id="codigo-ajuda" class="mt-1.5 text-xs text-muted-foreground">
                  Letras minúsculas, números e hífen. Ex.: <span class="text-foreground">curso-ia</span>.
                  <span v-if="codigoMudou" class="text-amber-700 dark:text-amber-300">Ao salvar, o link antigo (/f/{{ formulario.codigo }}) para de funcionar.</span>
                </p>
              </div>
            </section>

            <!-- Ajustar com IA -->
            <section class="cartao-painel flex flex-col gap-3 border-violet-500/25 bg-gradient-to-br from-violet-500/[0.05] to-fuchsia-500/[0.03] p-4 sm:p-5">
              <header class="flex items-start gap-3">
                <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white" aria-hidden="true">
                  <i class="fa-solid fa-wand-magic-sparkles text-[13px]" />
                </span>
                <div class="min-w-0">
                  <h3 class="text-sm font-medium leading-tight">Ajustar com IA</h3>
                  <p class="mt-0.5 text-xs text-muted-foreground">Peça a mudança em texto. A IA aplica aqui; você confere na prévia e salva.</p>
                </div>
              </header>
              <form class="flex flex-1 flex-col gap-2" @submit.prevent="ajustarComIa">
                <label for="pedido-ajuste" class="sr-only">O que mudar</label>
                <textarea
                  id="pedido-ajuste"
                  v-model="pedidoIa"
                  rows="3"
                  maxlength="2000"
                  :disabled="ajustando"
                  placeholder="Ex.: Acrescente uma pergunta sobre o melhor horário para as aulas e deixe o texto mais simpático."
                  class="min-h-[5.5rem] w-full flex-1 resize-y rounded-lg border border-border bg-card px-3 py-2.5 text-sm leading-relaxed placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:opacity-60"
                  @keydown.ctrl.enter.prevent="ajustarComIa"
                  @keydown.meta.enter.prevent="ajustarComIa"
                />
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-xs text-muted-foreground">Ctrl + Enter envia.</span>
                  <AppButton type="submit" size="sm" class="bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:brightness-110" :loading="ajustando">
                    <i v-if="!ajustando" class="fa-solid fa-wand-magic-sparkles text-xs" aria-hidden="true" />
                    Ajustar
                  </AppButton>
                </div>
              </form>
              <PainelProgressoIA
                v-if="progressoAjusteAtivo"
                :porcentagem="progressoAjustePct"
                :frases="['Lendo o seu pedido', 'Aplicando as mudanças', 'Conferindo as perguntas', 'Revisando tudo']"
              />
              <p v-if="erroIa" class="text-sm text-rose-600 dark:text-rose-400" role="alert">{{ erroIa }}</p>
              <div v-if="explicacaoIa" class="flex items-start gap-2 rounded-lg bg-violet-500/10 px-3 py-2.5 text-sm text-violet-900 dark:text-violet-100" role="status">
                <i class="fa-solid fa-circle-check mt-0.5 text-xs" aria-hidden="true" />
                <span class="min-w-0 flex-1">{{ explicacaoIa }} <span class="text-muted-foreground">Ainda não foi salvo.</span></span>
                <button
                  v-if="antesIa"
                  type="button"
                  class="shrink-0 rounded text-xs underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                  @click="desfazerIa"
                >
                  Desfazer
                </button>
              </div>
            </section>
          </div>

          <!-- Campos -->
          <section class="cartao-painel space-y-4 p-4 sm:p-5">
            <PainelSecaoTitulo icone="fa-list-check" titulo="Perguntas" :texto="`${rascunho.campos.length} ${rascunho.campos.length === 1 ? 'campo' : 'campos'} · arraste pela alça ou use ↑ ↓ para mudar a ordem`" />
            <p v-if="erroDe('campos')" class="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-red-600 dark:text-red-300" role="alert">{{ erroDe('campos') }}</p>
            <PainelFormulariosConstrutor v-model="rascunho.campos" />
          </section>

          <div class="grid gap-4 2xl:grid-cols-2">
            <!-- Aparência -->
            <section class="cartao-painel space-y-4 p-4 sm:p-5">
              <PainelSecaoTitulo icone="fa-palette" titulo="Aparência" texto="Uma cor ou degradê de duas cores, e o texto do botão de envio." />
              <PainelFormulariosEditorAparencia v-model="rascunho" :erros="errosVisiveis" />
            </section>

            <!-- Depois de enviar -->
            <section class="cartao-painel space-y-4 p-4 sm:p-5">
              <PainelSecaoTitulo icone="fa-circle-check" titulo="Depois de enviar" texto="Mensagem da tela final, WhatsApp e para onde levar a pessoa." />
              <PainelFormulariosEditorFinal v-model="rascunho" :erros="errosVisiveis" />
            </section>
          </div>

          <!-- Apagar -->
          <section class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-rose-500/30 px-4 py-3 sm:px-5">
            <p class="text-sm text-muted-foreground">Apagar o formulário apaga também todas as respostas dele.</p>
            <AppButton variant="ghost" size="sm" class="!text-red-600 hover:!bg-red-500/10 dark:!text-red-400" @click="pedirApagar">
              <i class="fa-regular fa-trash-can text-xs" aria-hidden="true" /> Apagar formulário
            </AppButton>
          </section>
        </div>

        <!-- Prévia -->
        <aside class="min-w-0 xl:sticky xl:top-32 xl:self-start" aria-label="Prévia do formulário">
          <div class="mb-2 flex items-center justify-between gap-2">
            <p class="text-sm text-muted-foreground"><i class="fa-solid fa-mobile-screen mr-1.5 text-xs" aria-hidden="true" />Prévia</p>
            <span v-if="sujo" class="text-xs text-amber-700 dark:text-amber-300">com alterações não salvas</span>
          </div>
          <PainelFormulariosPrevia :formulario="dadosPrevia" rolagem />
        </aside>
      </div>

      <!-- ================= Respostas ================= -->
      <div v-if="formulario && visitadas.has('respostas')" v-show="aba === 'respostas'" role="tabpanel" aria-label="Respostas">
        <PainelFormulariosRespostas :formulario="formulario" />
      </div>

      <!-- ================= Métricas ================= -->
      <div v-if="formulario && visitadas.has('metricas')" v-show="aba === 'metricas'" role="tabpanel" aria-label="Métricas" class="space-y-5">
        <PainelFormulariosResumoIA
          :formulario-id="formulario.id"
          :insights="formulario.insights"
          :em="formulario.insights_em"
          @gerado="aoGerarResumo"
        />
        <PainelFormulariosDashboard :formulario-id="formulario.id" :campos="formulario.campos" />
      </div>
    </template>

    <!-- Sair sem salvar -->
    <AppModal v-model="sairAberto" titulo="Sair sem salvar?" largura="sm">
      <p class="text-sm">Há alterações no formulário que ainda não foram salvas. Se sair agora, elas se perdem.</p>
      <template #rodape>
        <AppButton variant="ghost" @click="sairAberto = false">Continuar editando</AppButton>
        <AppButton variant="destructive" @click="sairSemSalvar">Sair sem salvar</AppButton>
      </template>
    </AppModal>

    <!-- Apagar formulário -->
    <AppModal v-model="apagarAberto" titulo="Apagar formulário" largura="sm" :travado="apagando">
      <div class="space-y-3 text-sm">
        <p>Apagar <strong class="font-medium">{{ formulario?.nome }}</strong>?</p>
        <p v-if="respostasParaApagar === null" class="text-muted-foreground">Contando as respostas...</p>
        <p v-else-if="respostasParaApagar" class="rounded-lg bg-amber-500/10 px-3 py-2 text-amber-800 dark:text-amber-200">
          <i class="fa-solid fa-triangle-exclamation mr-1 text-xs" aria-hidden="true" />
          {{ respostasParaApagar === 1 ? 'A resposta dele também será apagada' : `As ${respostasParaApagar} respostas dele também serão apagadas` }}.
        </p>
        <p class="text-muted-foreground">O link curto para de funcionar. Não dá para desfazer.</p>
        <p v-if="erroApagar" role="alert" class="text-red-600 dark:text-red-300">{{ erroApagar }}</p>
      </div>
      <template #rodape>
        <AppButton variant="ghost" :disabled="apagando" @click="apagarAberto = false">Cancelar</AppButton>
        <AppButton variant="destructive" :loading="apagando" :disabled="respostasParaApagar === null" @click="confirmarApagar">
          <i v-if="!apagando" class="fa-regular fa-trash-can" aria-hidden="true" />
          Apagar
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>
