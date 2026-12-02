<script setup lang="ts">
import type { ContatoAssistente, MensagemAssistente } from '#shared/types/assistente'

/**
 * A conversa com o assistente (Claude): mensagens, sugestões e campo de
 * pergunta. A resposta chega aos pedaços (streaming) e aparece enquanto é
 * escrita; cursos citados viram cartões (AssistenteResposta).
 * No site, antes da primeira pergunta, pede nome e WhatsApp (o lead), que
 * ficam guardados no navegador para quem volta. Usada na bolha do site e no
 * "Testar" do painel (sem pedir contato).
 */
const props = withDefaults(defineProps<{
  nome: string
  saudacao: string
  sugestoes?: string[]
  /** Teste do painel: vai com o login da equipe e não fica salvo. */
  teste?: boolean
  /** Cabeçalhos extras (o login da equipe, no teste do painel). */
  obterCabecalhos?: () => Promise<Record<string, string>>
  /** Guarda a conversa na aba do navegador (site): reabrir mostra o histórico. */
  guardar?: boolean
  /** Site: pede nome e WhatsApp antes de liberar a conversa. */
  pedirContato?: boolean
}>(), { sugestoes: () => [], teste: false, obterCabecalhos: undefined, guardar: false, pedirContato: false })

const CHAVE = 'academy-assistente-conversa'
const CHAVE_CONTATO = 'academy-assistente-contato'
const MAX_PERGUNTA = 800

function novoCodigo(): string {
  return typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : visitanteId()
}

const conversa = ref(novoCodigo())
const mensagens = ref<(MensagemAssistente & { erro?: boolean })[]>([])
const pergunta = ref('')
const respondendo = ref(false)
const esperandoPrimeiroPedaco = ref(false)
const lista = ref<HTMLElement | null>(null)
const campo = ref<HTMLTextAreaElement | null>(null)
let controle: AbortController | null = null

// Cursos do site para os cartões (a mesma busca da página inicial).
const { data: cursos, status: statusCursos } = useCursosPublicos()
const carregandoCursos = computed(() => statusCursos.value === 'idle' || statusCursos.value === 'pending')

// ---- Contato (nome e WhatsApp) -------------------------------------------------
const contato = ref<ContatoAssistente | null>(null)
const precisaContato = computed(() => props.pedirContato && !contato.value)
const nomeContato = ref('')
const whatsContato = ref('')
const errosContato = ref<{ nome?: string, whatsapp?: string }>({})
const erroContato = ref('')
const enviandoContato = ref(false)
const idNome = useId()
const idWhats = useId()
const primeiroNome = computed(() => (contato.value ? primeiroNomeContato(contato.value.nome) : ''))

function lerContatoSalvo(): ContatoAssistente | null {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_CONTATO) ?? 'null') as Partial<ContatoAssistente> | null
    if (!salvo) return null
    const erros = validarContatoAssistente(salvo.nome, salvo.whatsapp)
    if (erros.nome || erros.whatsapp) return null
    return { nome: limparNomeContato(salvo.nome), whatsapp: somenteDigitos(salvo.whatsapp) }
  } catch {
    return null
  }
}

async function salvarContato() {
  if (enviandoContato.value) return
  erroContato.value = ''
  const erros = validarContatoAssistente(nomeContato.value, whatsContato.value)
  errosContato.value = erros
  if (erros.nome || erros.whatsapp) {
    document.getElementById(erros.nome ? idNome : idWhats)?.focus()
    return
  }
  const dados: ContatoAssistente = { nome: limparNomeContato(nomeContato.value), whatsapp: somenteDigitos(whatsContato.value) }
  enviandoContato.value = true
  try {
    await $fetch('/api/assistente/contato', {
      method: 'POST',
      body: { ...dados, visitante: visitanteId(), pagina: location.pathname }
    })
  } catch (erro) {
    erroContato.value = mensagemDoErro(erro, 'Não deu para continuar agora. Confira a internet e tente de novo.')
    return
  } finally {
    enviandoContato.value = false
  }
  contato.value = dados
  try {
    localStorage.setItem(CHAVE_CONTATO, JSON.stringify(dados))
  } catch { /* sem armazenamento: vale só nesta visita */ }
  rolarParaFim()
  nextTick(() => campo.value?.focus())
}

// ---- Conversa ------------------------------------------------------------------
onMounted(() => {
  if (props.pedirContato) contato.value = lerContatoSalvo()
  if (!props.guardar) return
  try {
    const salvo = JSON.parse(sessionStorage.getItem(CHAVE) ?? 'null') as { conversa: string, mensagens: MensagemAssistente[] } | null
    if (salvo?.conversa && Array.isArray(salvo.mensagens)) {
      conversa.value = salvo.conversa
      mensagens.value = salvo.mensagens
    }
  } catch { /* sem histórico */ }
  rolarParaFim()
})
onBeforeUnmount(() => controle?.abort())

function guardarConversa() {
  if (!props.guardar) return
  try {
    sessionStorage.setItem(CHAVE, JSON.stringify({ conversa: conversa.value, mensagens: mensagens.value.filter(m => !m.erro) }))
  } catch { /* ok */ }
}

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
  el.style.height = `${Math.min(el.scrollHeight, 120)}px`
}

async function perguntar(texto = pergunta.value) {
  const conteudo = texto.trim().slice(0, MAX_PERGUNTA)
  if (!conteudo || respondendo.value || precisaContato.value) return
  pergunta.value = ''
  nextTick(ajustarAltura)

  const historico = mensagens.value.filter(m => !m.erro).map(({ role, content }) => ({ role, content }))
  historico.push({ role: 'user', content: conteudo })
  mensagens.value.push({ role: 'user', content: conteudo })
  const resposta = reactive<MensagemAssistente & { erro?: boolean }>({ role: 'assistant', content: '' })
  mensagens.value.push(resposta)
  respondendo.value = true
  esperandoPrimeiroPedaco.value = true
  rolarParaFim()

  controle = new AbortController()
  try {
    const extras = props.obterCabecalhos ? await props.obterCabecalhos() : {}
    const r = await fetch('/api/assistente', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...extras },
      body: JSON.stringify({
        mensagens: historico,
        conversa: conversa.value,
        visitante: visitanteId(),
        pagina: location.pathname,
        contato: props.pedirContato ? contato.value : undefined,
        teste: props.teste
      }),
      signal: controle.signal
    })
    if (!r.ok || !r.body) {
      const corpo = await r.json().catch(() => null) as { statusMessage?: string } | null
      resposta.erro = true
      resposta.content = corpo?.statusMessage || 'Não consegui responder agora. Tente de novo em instantes.'
      return
    }
    const leitor = r.body.getReader()
    const decodificar = new TextDecoder()
    for (;;) {
      const { value, done } = await leitor.read()
      if (done) break
      esperandoPrimeiroPedaco.value = false
      resposta.content += decodificar.decode(value, { stream: true })
      rolarParaFim()
    }
    if (!resposta.content.trim()) {
      resposta.erro = true
      resposta.content = 'Não consegui responder agora. Tente de novo em instantes.'
    }
  } catch (erro) {
    if ((erro as Error)?.name === 'AbortError') return
    resposta.erro = true
    resposta.content ||= 'Sem conexão. Confira a internet e tente de novo.'
  } finally {
    respondendo.value = false
    esperandoPrimeiroPedaco.value = false
    controle = null
    guardarConversa()
    rolarParaFim()
    nextTick(() => campo.value?.focus())
  }
}

function aoTeclar(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    void perguntar()
  }
}

function recomecar() {
  controle?.abort()
  mensagens.value = []
  conversa.value = novoCodigo()
  guardarConversa()
  nextTick(() => focar())
}

function focar() {
  if (precisaContato.value) document.getElementById(idNome)?.focus()
  else campo.value?.focus()
}

/** A resposta que está chegando ainda não tem nada para mostrar (só os pontinhos). */
function semNadaAinda(m: MensagemAssistente, i: number) {
  return respondendo.value && i === mensagens.value.length - 1 && (esperandoPrimeiroPedaco.value || !partesDaResposta(m.content).length)
}

const temPergunta = computed(() => mensagens.value.some(m => m.role === 'user'))

defineExpose({ recomecar, focar, temPergunta })
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div ref="lista" class="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4" aria-live="polite" aria-relevant="additions text">
      <!-- Saudação -->
      <div class="flex items-end gap-2">
        <span class="mb-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-600 text-[11px] text-white" aria-hidden="true">
          <i class="fa-solid fa-graduation-cap" />
        </span>
        <div class="bolha bolha-ia">
          <p>{{ saudacao }}</p>
        </div>
      </div>

      <template v-for="(m, i) in mensagens" :key="i">
        <div v-if="m.role === 'user'" class="flex justify-end">
          <div class="bolha bolha-pessoa whitespace-pre-wrap break-words">{{ m.content }}</div>
        </div>
        <div v-else class="flex items-end gap-2">
          <span class="mb-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-600 text-[11px] text-white" aria-hidden="true">
            <i class="fa-solid fa-graduation-cap" />
          </span>
          <div v-if="!m.erro && semNadaAinda(m, i)" class="bolha bolha-ia" role="status">
            <span class="sr-only">{{ nome }} está escrevendo</span>
            <span class="flex h-5 items-center gap-1" aria-hidden="true">
              <span class="ponto" /><span class="ponto [animation-delay:150ms]" /><span class="ponto [animation-delay:300ms]" />
            </span>
          </div>
          <div v-else-if="m.erro" class="bolha border border-rose-500/25 bg-rose-500/10 text-rose-800 dark:text-rose-200" role="alert">
            <i class="fa-solid fa-triangle-exclamation mr-1 text-xs" aria-hidden="true" />{{ m.content }}
          </div>
          <AssistenteResposta
            v-else
            :texto="m.content"
            :cursos="cursos ?? []"
            :carregando-cursos="carregandoCursos"
            :nova-aba="teste"
          />
        </div>
      </template>
    </div>

    <!-- Nome e WhatsApp antes da primeira pergunta (só no site) -->
    <form v-if="precisaContato" class="border-t border-border px-4 pb-3 pt-3.5" novalidate @submit.prevent="salvarContato">
      <p class="text-sm text-foreground">Antes de começar, como podemos te chamar?</p>
      <div class="mt-2.5 space-y-2.5">
        <AppInput
          :id="idNome"
          v-model="nomeContato"
          label="Seu nome"
          site
          autocomplete="name"
          :maxlength="80"
          enterkeyhint="next"
          :erro="errosContato.nome"
        />
        <AppInput
          :id="idWhats"
          v-model="whatsContato"
          label="WhatsApp com DDD"
          site
          type="tel"
          inputmode="tel"
          autocomplete="tel-national"
          placeholder="(11) 91234-5678"
          :maxlength="15"
          :formatar="formatarTelefone"
          enterkeyhint="go"
          :erro="errosContato.whatsapp"
        />
      </div>
      <p v-if="erroContato" role="alert" class="mt-2.5 text-sm text-red-600 dark:text-red-300">{{ erroContato }}</p>
      <button
        type="submit"
        class="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 text-[15px] font-normal text-white transition-[background-color,transform,opacity] hover:bg-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 active:scale-[0.98] disabled:opacity-60"
        :disabled="enviandoContato"
        :aria-busy="enviandoContato || undefined"
      >
        <span v-if="enviandoContato" class="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
        Começar conversa
      </button>
      <p class="mt-2 flex items-center justify-center gap-1.5 text-center text-[11px] text-muted-foreground">
        <i class="fa-solid fa-lock text-[9px]" aria-hidden="true" />
        Usamos seu contato para responder suas dúvidas.
      </p>
    </form>

    <template v-else>
      <!-- Sugestões (antes da primeira pergunta) -->
      <div v-if="!temPergunta && sugestoes.length" class="flex flex-wrap gap-1.5 px-4 pb-3">
        <button
          v-for="s in sugestoes"
          :key="s"
          type="button"
          class="rounded-full border border-violet-500/25 bg-violet-500/[0.06] px-3 py-1.5 text-left text-[13px] text-violet-800 transition-[background-color,transform] hover:bg-violet-500/[0.12] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-200"
          :disabled="respondendo"
          @click="perguntar(s)"
        >
          {{ s }}
        </button>
      </div>

      <!-- Pergunta -->
      <form class="border-t border-border p-3" @submit.prevent="perguntar()">
        <div class="flex items-end gap-2 rounded-2xl border border-border bg-background px-3 py-2 transition-[border-color,box-shadow] focus-within:border-violet-500 focus-within:ring-2 focus-within:ring-violet-500/20">
          <label for="pergunta-assistente" class="sr-only">Escreva sua pergunta</label>
          <textarea
            id="pergunta-assistente"
            ref="campo"
            v-model="pergunta"
            rows="1"
            :maxlength="MAX_PERGUNTA"
            :placeholder="primeiroNome ? `Escreva sua dúvida, ${primeiroNome}…` : 'Escreva sua dúvida…'"
            enterkeyhint="send"
            class="max-h-[120px] min-h-[24px] flex-1 resize-none bg-transparent py-0.5 text-[15px] leading-6 text-foreground outline-none placeholder:text-muted-foreground"
            @input="ajustarAltura"
            @keydown="aoTeclar"
          />
          <button
            type="submit"
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white transition-[background-color,transform,opacity] hover:bg-violet-700 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:opacity-40"
            :disabled="respondendo || !pergunta.trim()"
            aria-label="Enviar pergunta"
          >
            <i class="fa-solid fa-arrow-up text-sm" aria-hidden="true" />
          </button>
        </div>
        <p class="mt-1.5 text-center text-[11px] text-muted-foreground">Respostas feitas por IA. Confirme detalhes importantes com a equipe.</p>
      </form>
    </template>
  </div>
</template>

<style scoped>
.bolha {
  max-width: 85%;
  border-radius: 1.1rem;
  padding: 0.55rem 0.85rem;
  font-size: 0.9375rem;
  line-height: 1.45;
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
@media (prefers-reduced-motion: reduce) {
  .ponto { animation: none; }
}
</style>
