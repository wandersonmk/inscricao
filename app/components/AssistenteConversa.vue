<script setup lang="ts">
import type { MensagemAssistente } from '#shared/types/assistente'

/**
 * A conversa com o assistente (Claude): mensagens, sugestões e campo de
 * pergunta. A resposta chega aos pedaços (streaming) e aparece enquanto é
 * escrita. Usada na bolha do site e no "Testar" do painel.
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
}>(), { sugestoes: () => [], teste: false, obterCabecalhos: undefined, guardar: false })

const CHAVE = 'academy-assistente-conversa'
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

onMounted(() => {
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
  if (!conteudo || respondendo.value) return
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
  nextTick(() => campo.value?.focus())
}

const temPergunta = computed(() => mensagens.value.some(m => m.role === 'user'))

defineExpose({ recomecar, focar: () => campo.value?.focus(), temPergunta })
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
          <div v-if="!m.content && respondendo && esperandoPrimeiroPedaco" class="bolha bolha-ia" role="status">
            <span class="sr-only">{{ nome }} está escrevendo</span>
            <span class="flex h-5 items-center gap-1" aria-hidden="true">
              <span class="ponto" /><span class="ponto [animation-delay:150ms]" /><span class="ponto [animation-delay:300ms]" />
            </span>
          </div>
          <div v-else-if="m.erro" class="bolha border border-rose-500/25 bg-rose-500/10 text-rose-800 dark:text-rose-200" role="alert">
            <i class="fa-solid fa-triangle-exclamation mr-1 text-xs" aria-hidden="true" />{{ m.content }}
          </div>
          <!-- eslint-disable-next-line vue/no-v-html -- texto escapado em htmlDoChat -->
          <div v-else class="bolha bolha-ia texto-chat" v-html="htmlDoChat(m.content)" />
        </div>
      </template>
    </div>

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
          placeholder="Escreva sua dúvida…"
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
  font-weight: 600;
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
