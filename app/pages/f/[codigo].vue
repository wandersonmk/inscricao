<script setup lang="ts">
// Formulário de link curto: /f/<codigo>. Lido no servidor (abre já pronto,
// também na prévia do WhatsApp). Conta a visita e o "começou a preencher"
// para o dashboard e envia as respostas, que viram um lead no painel.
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
  meta: [{ name: 'robots', content: 'noindex, nofollow' }]
})
useSeoMeta({
  description: () => formulario.value?.descricao ?? undefined,
  ogTitle: () => formulario.value?.titulo,
  ogDescription: () => formulario.value?.descricao ?? undefined
})

const respostas = ref<Record<string, unknown>>({})
const erros = ref<Record<string, string>>({})
const erroGeral = ref('')
const enviando = ref(false)
const enviado = ref(false)
/** O formulário foi desligado enquanto a pessoa preenchia. */
const fechado = ref(false)
const visual = ref<{ focarPrimeiroErro: () => void } | null>(null)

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

// Ao corrigir um campo com erro, o aviso dele some na hora.
watch(respostas, (atuais) => {
  if (!formulario.value || !Object.keys(erros.value).length) return
  const restantes = { ...erros.value }
  for (const id of Object.keys(restantes)) {
    const campo = formulario.value.campos.find(c => c.id === id)
    if (campo && !errosDoFormulario([campo], atuais)[id]) delete restantes[id]
  }
  erros.value = restantes
  if (!Object.keys(restantes).length) erroGeral.value = ''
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

async function mostrarErros(encontrados: Record<string, string>) {
  erros.value = encontrados
  const n = Object.keys(encontrados).length
  erroGeral.value = n === 1 ? 'Confira o campo marcado em vermelho.' : `Confira os ${n} campos marcados em vermelho.`
  await nextTick()
  visual.value?.focarPrimeiroErro()
}

async function enviar() {
  const f = formulario.value
  if (!f || enviando.value) return
  erroGeral.value = ''
  const encontrados = errosDoFormulario(f.campos, respostas.value)
  if (Object.keys(encontrados).length) {
    await mostrarErros(encontrados)
    return
  }
  erros.value = {}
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
    window.scrollTo({ top: 0 })
  } catch (e) {
    const falha = e as { statusCode?: number, data?: { data?: { erros?: Record<string, string> } } }
    const doServidor = Object.fromEntries(Object.entries(falha.data?.data?.erros ?? {}).filter(([id]) => f.campos.some(c => c.id === id)))
    if (Object.keys(doServidor).length) await mostrarErros(doServidor)
    else if (falha.statusCode === 410) fechado.value = true
    else erroGeral.value = mensagemDoErro(e, 'Não foi possível enviar agora. Confira sua internet e tente de novo.')
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <div class="mx-auto w-full max-w-[640px]">
    <!-- Não encontrado ou fora do ar -->
    <div v-if="!formulario" class="cartao-site px-6 py-12 text-center sm:px-10">
      <span class="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-violet-50 text-violet-700">
        <i class="fa-solid text-2xl" :class="naoExiste ? 'fa-link-slash' : 'fa-wifi'" aria-hidden="true" />
      </span>
      <h1 class="mt-6 text-2xl font-semibold tracking-tight text-slate-950">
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
          class="botao-site h-14 w-full max-w-xs rounded-xl text-lg"
          :disabled="status === 'pending'"
          @click="refresh()"
        >
          <i class="fa-solid fa-rotate-right text-base" aria-hidden="true" />
          Tentar de novo
        </button>
        <NuxtLink to="/" class="rounded text-[15px] text-violet-700 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
          Conhecer a Agzap Academy
        </NuxtLink>
      </div>
    </div>

    <FormularioMoldura v-else :cor="formulario.aparencia.cor">
      <div class="cartao-site px-5 py-7 sm:px-10 sm:py-10">
        <FormularioSucesso v-if="enviado" :aparencia="formulario.aparencia" :titulo="formulario.titulo" />

        <div v-else-if="fechado" class="py-6 text-center" role="alert">
          <span class="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-50 text-amber-700">
            <i class="fa-solid fa-lock text-2xl" aria-hidden="true" />
          </span>
          <h1 class="mt-6 text-2xl font-semibold tracking-tight text-slate-950">Formulário encerrado</h1>
          <p class="mx-auto mt-3 max-w-sm text-[17px] leading-relaxed text-slate-600">
            Este formulário não está mais recebendo respostas. Obrigado pelo interesse!
          </p>
        </div>

        <FormularioVisual
          v-else
          ref="visual"
          v-model:respostas="respostas"
          :formulario="formulario"
          :erros="erros"
          :erro-geral="erroGeral"
          :enviando="enviando"
          @enviar="enviar"
          @toque="aoTocar"
        />
      </div>

      <p v-if="!enviado" class="mt-5 flex items-center justify-center gap-2 text-center text-sm text-slate-500">
        <i class="fa-solid fa-lock text-xs" aria-hidden="true" />
        Suas respostas ficam só com a equipe da Agzap Academy.
      </p>
    </FormularioMoldura>
  </div>
</template>
