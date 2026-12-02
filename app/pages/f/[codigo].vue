<script setup lang="ts">
// Formulário de link curto: /f/<codigo>. Lido no servidor (abre já pronto,
// também na prévia do WhatsApp). Uma pergunta por vez (<FormularioEtapas>),
// num fundo na cor do formulário. Conta a visita e o "começou a preencher"
// para o dashboard e envia as respostas uma vez, no fim; viram um lead no painel.
definePageMeta({ layout: 'formulario' })

const rota = useRoute()
const codigo = computed(() => String(rota.params.codigo ?? '').toLowerCase())

const { data: formulario, error, refresh, status } = await useFetch<FormularioPublico>(
  () => `/api/f/${encodeURIComponent(codigo.value)}`,
  { key: `formulario-${codigo.value}` }
)

const naoExiste = computed(() => error.value?.statusCode === 404)

useHead({
  title: () => formulario.value?.titulo ?? (naoExiste.value ? 'Formulário não encontrado' : 'Formulário'),
  meta: [
    { name: 'robots', content: 'noindex, nofollow' },
    // Android: o teclado encolhe a página (o botão de continuar fica à vista).
    { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content' }
  ]
})
useSeoMeta({
  description: () => formulario.value?.descricao ?? undefined,
  ogTitle: () => formulario.value?.titulo,
  ogDescription: () => formulario.value?.descricao ?? undefined
})

const respostas = ref<Record<string, unknown>>({})
const erroGeral = ref('')
const enviando = ref(false)
const enviado = ref(false)
/** O formulário foi desligado enquanto a pessoa preenchia. */
const fechado = ref(false)
const etapas = ref<{ mostrarErros: (erros: Record<string, string>) => Promise<void> } | null>(null)

/** Mesma chave em todos os reenvios: o servidor não duplica o lead. */
let chaveEnvio = ''
function novaChave(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6]! & 0x0f) | 0x40
  b[8] = (b[8]! & 0x3f) | 0x80
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

// ---- Eventos do dashboard (silenciosos: falha nunca atrapalha) -------------
function registrar(evento: 'visita' | 'inicio') {
  if (!formulario.value) return
  try {
    void fetch('/api/f/evento', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ formulario: formulario.value.id, visitante: visitanteId(), evento, origem: origemDaVisita() }),
      keepalive: true
    }).catch(() => {})
  } catch { /* navegador antigo: sem registro */ }
}

let comecou = false
function aoTocar() {
  if (comecou) return
  comecou = true
  registrar('inicio')
}

onMounted(() => registrar('visita'))

function utmDaUrl(): Record<string, string> | undefined {
  const saida: Record<string, string> = {}
  for (const chave of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
    const valor = rota.query[chave]
    if (typeof valor === 'string' && valor.trim()) saida[chave] = valor.trim().slice(0, 100)
  }
  return Object.keys(saida).length ? saida : undefined
}

// Mexeu de novo nas respostas: o aviso da falha anterior sai.
watch(respostas, () => {
  erroGeral.value = ''
})

/** Respostas limpas: sem vazios, textos sem espaço sobrando, número com ponto. */
function respostasParaEnviar(campos: CampoFormulario[]) {
  const saida: Record<string, unknown> = {}
  for (const campo of campos) {
    const valor = respostas.value[campo.id]
    if (valor === undefined || valor === null || valor === '' || (Array.isArray(valor) && !valor.length)) continue
    if (typeof valor === 'string') saida[campo.id] = campo.tipo === 'numero' ? valor.trim().replace(',', '.') : valor.trim()
    else saida[campo.id] = valor
  }
  return saida
}

/** Chamado pela última etapa, já com tudo conferido. */
async function enviar() {
  const f = formulario.value
  if (!f || enviando.value) return
  erroGeral.value = ''
  chaveEnvio ||= novaChave()
  enviando.value = true
  try {
    await $fetch('/api/f/responder', {
      method: 'POST',
      body: {
        formulario: f.id,
        chaveEnvio,
        respostas: respostasParaEnviar(f.campos),
        visitante: visitanteId(),
        origem: origemDaVisita(),
        utm: utmDaUrl()
      }
    })
    enviado.value = true
  } catch (e) {
    const falha = e as { statusCode?: number, data?: { data?: { erros?: Record<string, string> } } }
    const doServidor = Object.fromEntries(Object.entries(falha.data?.data?.erros ?? {}).filter(([id]) => f.campos.some(c => c.id === id)))
    // O servidor recusou uma resposta: volta para a pergunta dela.
    if (Object.keys(doServidor).length) await etapas.value?.mostrarErros(doServidor)
    else if (falha.statusCode === 410) fechado.value = true
    else erroGeral.value = mensagemDoErro(e, 'Não foi possível enviar agora. Confira sua internet e tente de novo.')
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <FormularioPalco :cor="formulario?.aparencia.cor" :cor2="formulario?.aparencia.cor2">
    <!-- Não encontrado ou fora do ar -->
    <div v-if="!formulario" class="cartao-site rounded-[28px] px-6 py-12 text-center sm:px-12">
      <span class="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[color:var(--cor-fundo)] text-[color:var(--cor-forte)]">
        <i class="fa-solid text-2xl" :class="naoExiste ? 'fa-link-slash' : 'fa-wifi'" aria-hidden="true" />
      </span>
      <h1 class="mt-6 text-[26px] font-semibold tracking-tight text-slate-950">
        {{ naoExiste ? 'Formulário não encontrado' : 'Não foi possível abrir agora' }}
      </h1>
      <p class="mx-auto mt-3 max-w-sm text-[17px] leading-relaxed text-slate-600">
        {{ naoExiste
          ? 'Este link não existe ou o formulário não está mais recebendo respostas. Confira o link com quem enviou para você.'
          : 'Pode ser a internet ou uma instabilidade rápida. Tente de novo em instantes.' }}
      </p>
      <div class="mt-8 flex flex-col items-center gap-3">
        <button
          v-if="!naoExiste"
          type="button"
          class="flex h-14 w-full max-w-xs items-center justify-center gap-2.5 rounded-2xl bg-[color:var(--cor-forte)] bg-[image:var(--degrade)] text-lg text-white transition-[filter] hover:brightness-110 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[color:var(--cor-suave)] disabled:cursor-wait disabled:opacity-80"
          :disabled="status === 'pending'"
          @click="refresh()"
        >
          <i class="fa-solid fa-rotate-right text-base" aria-hidden="true" />
          Tentar de novo
        </button>
        <NuxtLink to="/" class="rounded text-[15px] text-[color:var(--cor-forte)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--cor-suave)]">
          Conhecer a Agzap Academy
        </NuxtLink>
      </div>
    </div>

    <!-- Desligado enquanto a pessoa preenchia -->
    <div v-else-if="fechado" class="cartao-site rounded-[28px] px-6 py-12 text-center sm:px-12" role="alert">
      <span class="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-50 text-amber-700">
        <i class="fa-solid fa-lock text-2xl" aria-hidden="true" />
      </span>
      <h1 class="mt-6 text-[26px] font-semibold tracking-tight text-slate-950">Formulário encerrado</h1>
      <p class="mx-auto mt-3 max-w-sm text-[17px] leading-relaxed text-slate-600">
        Este formulário não está mais recebendo respostas. Obrigado pelo interesse!
      </p>
    </div>

    <FormularioEtapas
      v-else
      ref="etapas"
      v-model:respostas="respostas"
      :formulario="formulario"
      :enviando="enviando"
      :enviado="enviado"
      :erro-geral="erroGeral"
      @enviar="enviar"
      @toque="aoTocar"
    />

    <template v-if="formulario && !enviado && !fechado" #rodape>
      <p class="flex items-center justify-center gap-2">
        <i class="fa-solid fa-lock text-[10px]" aria-hidden="true" />
        Suas respostas ficam só com a equipe da Agzap Academy.
      </p>
    </template>
  </FormularioPalco>
</template>
