<script setup lang="ts">
// O formulário uma pergunta por vez (<FormularioEtapas :formulario
// v-model:respostas @enviar @toque />), usado na página pública /f/<codigo> e
// na prévia do painel (`previa`). Tem abertura (se houver descrição), número
// da etapa e barra de progresso; Enter avança (Shift+Enter pula linha no texto
// longo); na escolha única, escolher já avança; atalhos A, B, C... ou 1, 2, 3.
// Cada etapa é conferida antes de avançar. Na última, o botão usa o texto da
// aparência e emite `enviar` (quem usa faz o envio). Fica dentro de
// <FormularioMoldura> (cor de destaque).
type Dados = Pick<FormularioPublico, 'titulo' | 'descricao' | 'campos' | 'aparencia'>

const props = withDefaults(defineProps<{
  formulario: Dados
  enviando?: boolean
  /** Mostra a tela final (depois de enviar). */
  enviado?: boolean
  /** Aviso geral acima dos botões (falha no envio). */
  erroGeral?: string
  /** Prefixo dos ids dos campos (a prévia usa outro). */
  prefixo?: string
  /** Prévia do painel: teclado só com o foco aqui dentro, sem foco automático. */
  previa?: boolean
  /** Caixa estreita (prévia): letras e espaços menores. */
  compacto?: boolean
  /** h1 na página pública; h2 na prévia do painel. */
  tagTitulo?: 'h1' | 'h2'
}>(), { enviando: false, enviado: false, erroGeral: '', prefixo: 'campo', previa: false, compacto: false, tagTitulo: 'h1' })

const respostas = defineModel<Record<string, unknown>>('respostas', { required: true })
const emit = defineEmits<{ enviar: [], toque: [] }>()

/** Espera depois de escolher uma opção, para a pessoa ver a marcação. */
const ESPERA_AVANCO = 450
const COM_OPCOES: TipoCampo[] = ['escolha', 'multipla', 'sim_nao']
const AVANCA_SOZINHO: TipoCampo[] = ['escolha', 'sim_nao', 'escala']

const raiz = ref<HTMLElement | null>(null)
const acoes = ref<HTMLElement | null>(null)

const campos = computed(() => props.formulario.campos)
const total = computed(() => campos.value.length)
const temIntro = computed(() => !!props.formulario.descricao?.trim())
const primeira = computed(() => (temIntro.value ? -1 : 0))

const etapa = ref(primeira.value)
const direcao = ref<1 | -1>(1)
const erros = ref<Record<string, string>>({})
const tremendo = ref(false)

const campoAtual = computed(() => (etapa.value >= 0 ? campos.value[etapa.value] : undefined))
const ultima = computed(() => etapa.value >= 0 && etapa.value === total.value - 1)
const podeVoltar = computed(() => etapa.value > primeira.value)
const textoBotao = computed(() => (ultima.value ? props.formulario.aparencia.botao || APARENCIA_PADRAO.botao : 'Continuar'))
const progresso = computed(() => {
  if (props.enviado) return 100
  if (etapa.value < 0 || !total.value) return 0
  return Math.round(((etapa.value + 1) / total.value) * 100)
})
const minutos = computed(() => Math.max(1, Math.round((total.value * 12) / 60)))
const chaveTela = computed(() => {
  if (props.enviado) return 'fim'
  if (etapa.value < 0) return 'intro'
  return campoAtual.value ? `c-${campoAtual.value.id}` : 'vazio'
})
const anuncio = computed(() => (campoAtual.value && !props.enviado ? `Pergunta ${etapa.value + 1} de ${total.value}` : ''))

// ---- Navegação ----------------------------------------------------------------
let focarAoEntrar = false
let avanco: ReturnType<typeof setTimeout> | undefined

function cancelarAvanco() {
  clearTimeout(avanco)
  avanco = undefined
}

function irPara(n: number, dir: 1 | -1) {
  cancelarAvanco()
  direcao.value = dir
  focarAoEntrar = true
  etapa.value = n
  subirSePreciso()
}

function comecar() {
  tocar()
  irPara(0, 1)
}

function voltar() {
  if (podeVoltar.value) irPara(etapa.value - 1, -1)
}

function balancar() {
  tremendo.value = false
  requestAnimationFrame(() => {
    tremendo.value = true
  })
}

function continuar() {
  cancelarAvanco()
  if (props.enviando || props.enviado) return
  if (etapa.value < 0) {
    comecar()
    return
  }
  const campo = campoAtual.value
  if (!campo) return
  const erro = errosDoFormulario([campo], respostas.value)[campo.id]
  if (erro) {
    erros.value = { ...erros.value, [campo.id]: erro }
    balancar()
    void nextTick(focarCampo)
    return
  }
  if (!ultima.value) {
    irPara(etapa.value + 1, 1)
    return
  }
  // Última etapa: confere tudo de novo (nada fica para trás) e envia.
  const todos = errosDoFormulario(campos.value, respostas.value)
  if (Object.keys(todos).length) {
    void mostrarErros(todos)
    return
  }
  emit('enviar')
}

/** Erros do envio (ou do servidor): volta para a primeira pergunta com erro. */
async function mostrarErros(encontrados: Record<string, string>) {
  erros.value = { ...encontrados }
  const indice = campos.value.findIndex(c => encontrados[c.id])
  if (indice < 0) return
  if (indice === etapa.value) {
    balancar()
    await nextTick()
    focarCampo()
  } else {
    irPara(indice, indice < etapa.value ? -1 : 1)
  }
}

/** Volta ao começo (prévia: "Recomeçar"). */
function reiniciar() {
  cancelarAvanco()
  focarAoEntrar = false
  direcao.value = -1
  erros.value = {}
  etapa.value = primeira.value
}

defineExpose({ mostrarErros, reiniciar })

function atualizar(id: string, valor: unknown) {
  respostas.value = { ...respostas.value, [id]: valor }
}

// Corrigiu: o aviso some na hora.
watch(respostas, (atuais) => {
  const ids = Object.keys(erros.value)
  if (!ids.length) return
  const restantes = { ...erros.value }
  for (const id of ids) {
    const campo = campos.value.find(c => c.id === id)
    if (!campo || !errosDoFormulario([campo], atuais)[id]) delete restantes[id]
  }
  erros.value = restantes
})

// Prévia: perguntas mudando no editor não deixam a etapa fora da lista.
watch([total, temIntro], () => {
  if (etapa.value < 0 && !temIntro.value) etapa.value = 0
  if (etapa.value > total.value - 1) etapa.value = Math.max(total.value - 1, primeira.value)
})

watch(() => props.enviado, (agora) => {
  cancelarAvanco()
  focarAoEntrar = false
  if (!agora && props.previa) reiniciar()
})

// ---- Foco e rolagem -------------------------------------------------------------
function blocoAtual() {
  return raiz.value?.querySelector<HTMLElement>(`[data-tela="${chaveTela.value}"]`) ?? null
}

function focarCampo() {
  const bloco = blocoAtual()
  if (!bloco) return
  const alvo = bloco.querySelector<HTMLElement>('input:checked')
    ?? bloco.querySelector<HTMLElement>('input, textarea, select')
    ?? bloco.querySelector<HTMLElement>('button')
  alvo?.focus({ preventScroll: true })
}

function aoEntrar() {
  if (!focarAoEntrar) return
  focarAoEntrar = false
  focarCampo()
}

function suave(): ScrollBehavior {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
}

/** Página pública: se o cartão ficou acima da tela, sobe até ele. */
function subirSePreciso() {
  if (props.previa || !import.meta.client || !raiz.value) return
  const topo = raiz.value.getBoundingClientRect().top
  if (topo < 0) window.scrollBy({ top: topo - 16, behavior: suave() })
}

/** Celular: o teclado abriu e cobriu os botões? Rola só o necessário. */
function mostrarAcoes() {
  const tela = window.visualViewport
  const el = acoes.value
  if (!tela || !el || !raiz.value?.contains(document.activeElement)) return
  const limite = tela.offsetTop + tela.height
  const fundo = el.getBoundingClientRect().bottom
  if (fundo > limite - 8) window.scrollBy({ top: fundo - limite + 16 })
}

// ---- Toque (conta o "começou a preencher" só com ação de verdade) -------------
let tocou = false
function tocar() {
  if (tocou) return
  tocou = true
  emit('toque')
}

// ---- Teclado ------------------------------------------------------------------------
let setaEm = 0
let digitos = ''
let digitosEm = 0

function clicarOpcao(seletor: string) {
  const el = blocoAtual()?.querySelector<HTMLInputElement>(seletor)
  if (!el) return false
  el.focus({ preventScroll: true })
  el.click()
  return true
}

function atalhoDaEscala(digito: string, campo: CampoFormulario) {
  const min = campo.min ?? 0
  const max = campo.max ?? 10
  const agora = Date.now()
  digitos = agora - digitosEm < 700 ? digitos + digito : digito
  digitosEm = agora
  let n = Number(digitos)
  if (n < min || n > max) {
    digitos = digito
    n = Number(digito)
  }
  return n >= min && n <= max && clicarOpcao(`input[value="${n}"]`)
}

function aoTeclar(e: KeyboardEvent) {
  if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return
  if (props.enviado || props.enviando) return
  const alvo = e.target instanceof HTMLElement ? e.target : null
  // Página pública: vale com o foco no cartão ou solto na página.
  if (!props.previa && alvo && alvo !== document.body && !raiz.value?.contains(alvo)) return
  if (e.key.startsWith('Arrow')) {
    setaEm = Date.now()
    return
  }
  const tag = alvo?.tagName ?? ''
  const tipo = alvo instanceof HTMLInputElement ? alvo.type : ''
  const digitando = tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && tipo !== 'radio' && tipo !== 'checkbox')

  if (e.key === 'Enter') {
    if (tag === 'BUTTON' || tag === 'A') return
    // Texto longo: Shift+Enter (e o Enter do celular) pulam linha.
    if (tag === 'TEXTAREA' && (e.shiftKey || window.matchMedia('(pointer: coarse)').matches)) return
    e.preventDefault()
    continuar()
    return
  }

  const campo = campoAtual.value
  if (digitando || !campo || e.key.length !== 1) return
  if (COM_OPCOES.includes(campo.tipo)) {
    // Letra da opção (A, B, C... / S, N) ou a posição (1 a 9).
    const achou = clicarOpcao(`input[data-tecla="${e.key.toUpperCase()}"]`)
      || (/^[1-9]$/.test(e.key) && clicarOpcao(`label:nth-of-type(${e.key}) input`))
    if (achou) e.preventDefault()
  } else if (campo.tipo === 'escala' && /^\d$/.test(e.key)) {
    if (atalhoDaEscala(e.key, campo)) e.preventDefault()
  }
}

function aoTeclarDentro(e: KeyboardEvent) {
  if (props.previa) aoTeclar(e)
}

/** Escolha única: clicar (ou teclar a letra) já avança; com as setas, não. */
function aoClicar(e: MouseEvent) {
  const alvo = e.target
  if (!(alvo instanceof HTMLInputElement) || alvo.type !== 'radio') return
  const campo = campoAtual.value
  if (!campo || !AVANCA_SOZINHO.includes(campo.tipo) || ultima.value) return
  if (Date.now() - setaEm < 150) return
  cancelarAvanco()
  avanco = setTimeout(continuar, ESPERA_AVANCO)
}

onMounted(() => {
  if (props.previa) return
  document.addEventListener('keydown', aoTeclar)
  window.visualViewport?.addEventListener('resize', mostrarAcoes)
  // Sem abertura, já deixa o cursor na 1ª pergunta (só com mouse: no celular
  // o teclado abriria por cima do título).
  if (etapa.value === 0 && window.matchMedia('(pointer: fine)').matches) focarCampo()
})

onBeforeUnmount(() => {
  cancelarAvanco()
  if (!import.meta.client) return
  document.removeEventListener('keydown', aoTeclar)
  window.visualViewport?.removeEventListener('resize', mostrarAcoes)
})

// ---- Classes ---------------------------------------------------------------------
const classeBotao = 'inline-flex items-center justify-center gap-2.5 rounded-2xl font-normal transition-[filter,transform,background-color,border-color] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[color:var(--cor-suave)] motion-safe:active:scale-[0.98] disabled:cursor-wait disabled:opacity-80'
const classePrincipal = computed(() => [
  classeBotao,
  'botao-cor bg-[color:var(--cor-forte)] bg-[image:var(--degrade)] text-white hover:brightness-110',
  props.compacto ? 'h-12 px-6 text-[16px]' : 'h-14 px-7 text-[18px]'
])
const classeVoltar = computed(() => [
  classeBotao,
  'border border-slate-300/80 bg-white/70 text-slate-700 hover:border-slate-400 hover:bg-white',
  props.compacto ? 'h-12 px-4 text-[15px]' : 'h-14 px-5 text-[17px]'
])
</script>

<template>
  <div
    ref="raiz"
    class="cartao relative overflow-hidden border border-white/80 bg-white/85 text-slate-900 backdrop-blur-xl"
    :class="compacto ? 'rounded-2xl' : 'rounded-[28px]'"
    @keydown="aoTeclarDentro"
    @input="tocar"
    @change="tocar"
  >
    <!-- Progresso -->
    <div
      class="absolute inset-x-0 top-0 h-1.5 bg-slate-900/[0.06] transition-opacity duration-300"
      :class="etapa < 0 && !enviado ? 'opacity-0' : ''"
      role="progressbar"
      aria-label="Progresso"
      :aria-valuenow="progresso"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuetext="enviado ? 'Concluído' : anuncio || 'Início'"
    >
      <div
        class="h-full rounded-r-full bg-[color:var(--cor-forte)] bg-[image:var(--degrade)] transition-[width] duration-500 ease-out motion-reduce:transition-none"
        :style="{ width: `${progresso}%` }"
      />
    </div>
    <p class="sr-only" aria-live="polite">{{ anuncio }}</p>

    <div :class="compacto ? 'px-5 pb-6 pt-7' : 'px-6 pb-8 pt-9 sm:px-12 sm:pb-11 sm:pt-11'">
      <!-- Título do formulário e posição -->
      <Transition name="esmaecer">
        <div v-if="campoAtual && !enviado" class="mb-7 flex items-center justify-between gap-4 text-slate-500" :class="compacto ? 'text-[12px]' : 'text-[13px] sm:text-[14px]'">
          <component :is="tagTitulo" class="min-w-0 truncate font-normal">{{ formulario.titulo }}</component>
          <span class="shrink-0 tabular-nums" aria-hidden="true">{{ etapa + 1 }} de {{ total }}</span>
        </div>
      </Transition>

      <Transition :name="direcao > 0 ? 'avancar' : 'voltar'" mode="out-in" @after-enter="aoEntrar">
        <!-- Tela final -->
        <div v-if="enviado" key="fim" data-tela="fim">
          <FormularioSucesso :aparencia="formulario.aparencia" :titulo="formulario.titulo" :previa="previa" :tag-titulo="tagTitulo" />
        </div>

        <!-- Abertura -->
        <div v-else-if="etapa < 0" key="intro" data-tela="intro">
          <p class="mb-5 inline-flex items-center gap-2 rounded-full bg-[color:var(--cor-fundo)] px-3 py-1 text-[13px] text-[color:var(--cor-forte)]">
            <i class="fa-regular fa-clock text-[12px]" aria-hidden="true" />
            {{ total }} {{ total === 1 ? 'pergunta' : 'perguntas' }} · cerca de {{ minutos }} {{ minutos === 1 ? 'minuto' : 'minutos' }}
          </p>
          <component
            :is="tagTitulo"
            class="font-semibold leading-[1.08] tracking-tight text-slate-950"
            :class="compacto ? 'text-[26px]' : 'text-[32px] sm:text-[44px]'"
          >
            {{ formulario.titulo }}
          </component>
          <p
            class="mt-4 whitespace-pre-line leading-relaxed text-slate-600"
            :class="compacto ? 'text-[16px]' : 'text-[18px] sm:text-[20px]'"
          >{{ formulario.descricao }}</p>
          <div ref="acoes" class="mt-9 flex items-center gap-4">
            <button type="button" :class="classePrincipal" @click="comecar">
              Começar
              <i class="fa-solid fa-arrow-right text-[15px]" aria-hidden="true" />
            </button>
            <span v-if="!compacto" class="dica-teclado hidden items-center gap-1.5 text-[13px] text-slate-500">
              ou aperte <kbd class="tecla">Enter ↵</kbd>
            </span>
          </div>
        </div>

        <!-- Uma pergunta -->
        <div v-else-if="campoAtual" :key="chaveTela" :data-tela="chaveTela" @click="aoClicar">
          <p class="mb-3 flex items-center gap-2 text-[14px] text-[color:var(--cor-forte)]">
            <span class="tabular-nums">{{ etapa + 1 }}</span>
            <i class="fa-solid fa-arrow-right text-[11px]" aria-hidden="true" />
            <span v-if="!campoAtual.obrigatorio" class="ml-1 text-slate-500">Opcional</span>
          </p>
          <div :class="{ tremendo }" @animationend="tremendo = false">
            <FormularioCampo
              :campo="campoAtual"
              :prefixo="prefixo"
              :model-value="respostas[campoAtual.id]"
              :erro="erros[campoAtual.id]"
              grande
              :compacto="compacto"
              @update:model-value="atualizar(campoAtual.id, $event)"
            />
          </div>

          <p
            v-if="erroGeral"
            class="mt-6 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[15px] leading-snug text-red-800"
            role="alert"
          >
            <i class="fa-solid fa-circle-exclamation mt-[3px] shrink-0" aria-hidden="true" />
            <span>{{ erroGeral }}</span>
          </p>

          <div ref="acoes" class="mt-8 flex flex-wrap items-center gap-3">
            <button v-if="podeVoltar" type="button" :class="classeVoltar" @click="voltar">
              <i class="fa-solid fa-arrow-left text-[14px]" aria-hidden="true" />
              Voltar
            </button>
            <button
              type="button"
              class="min-w-0 flex-1 sm:flex-none"
              :class="classePrincipal"
              :disabled="enviando"
              :aria-busy="enviando || undefined"
              @click="continuar"
            >
              <span v-if="enviando" class="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" />
              <span class="truncate">{{ enviando ? 'Enviando...' : textoBotao }}</span>
              <i v-if="!enviando" class="fa-solid text-[15px]" :class="ultima ? 'fa-paper-plane' : 'fa-arrow-right'" aria-hidden="true" />
            </button>
            <span v-if="!compacto" class="dica-teclado hidden items-center gap-1.5 text-[13px] text-slate-500">
              <template v-if="campoAtual.tipo === 'texto_longo'"><kbd class="tecla">Shift</kbd> + <kbd class="tecla">Enter</kbd> pula linha</template>
              <template v-else>ou aperte <kbd class="tecla">Enter ↵</kbd></template>
            </span>
          </div>
        </div>

        <!-- Prévia sem perguntas -->
        <div v-else key="vazio" data-tela="vazio" class="py-10 text-center">
          <p class="text-[15px] text-slate-500">Nenhuma pergunta ainda. Adicione perguntas ao lado.</p>
        </div>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.cartao {
  box-shadow:
    0 0 0 1px rgb(15 23 42 / 0.05),
    0 2px 4px rgb(15 23 42 / 0.04),
    0 24px 48px -18px rgb(15 23 42 / 0.16),
    0 48px 96px -32px var(--cor-suave);
}
.botao-cor {
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.2),
    0 12px 28px -12px var(--cor);
}
.tecla {
  @apply rounded-md border border-slate-300 bg-white px-1.5 py-0.5 text-[12px] text-slate-600 shadow-[0_1px_0_rgb(15_23_42/0.08)];
}
/* Dicas de teclado só onde há teclado de verdade. */
@media (hover: hover) and (pointer: fine) {
  .dica-teclado {
    display: inline-flex;
  }
}

.esmaecer-enter-active {
  transition: opacity 0.3s ease-out 0.15s;
}
.esmaecer-leave-active {
  transition: opacity 0.12s ease-in;
}
.esmaecer-enter-from,
.esmaecer-leave-to {
  opacity: 0;
}

/* Troca de etapa: desliza e esmaece (para a frente ou para trás). */
.avancar-enter-active,
.voltar-enter-active {
  transition: opacity 0.26s ease-out, transform 0.38s cubic-bezier(0.22, 1, 0.36, 1);
}
.avancar-leave-active,
.voltar-leave-active {
  transition: opacity 0.16s ease-in, transform 0.2s ease-in;
}
.avancar-enter-from,
.voltar-leave-to {
  opacity: 0;
  transform: translateX(36px);
}
.avancar-leave-to,
.voltar-enter-from {
  opacity: 0;
  transform: translateX(-36px);
}

@media (prefers-reduced-motion: reduce) {
  .avancar-enter-active,
  .voltar-enter-active,
  .avancar-leave-active,
  .voltar-leave-active {
    transition: opacity 0.12s linear;
  }
  .avancar-enter-from,
  .voltar-leave-to,
  .avancar-leave-to,
  .voltar-enter-from {
    transform: none;
  }
}

/* Etapa com erro: balança de leve. */
@media (prefers-reduced-motion: no-preference) {
  .tremendo {
    animation: tremer 0.4s cubic-bezier(0.36, 0.07, 0.19, 0.97);
  }
}
@keyframes tremer {
  10%,
  90% {
    transform: translateX(-1px);
  }
  20%,
  80% {
    transform: translateX(2px);
  }
  30%,
  50%,
  70% {
    transform: translateX(-4px);
  }
  40%,
  60% {
    transform: translateX(4px);
  }
}
</style>
