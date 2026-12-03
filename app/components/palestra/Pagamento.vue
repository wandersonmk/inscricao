<script setup lang="ts">
// Pagamento da palestra paga (<PalestraPagamento :titulo :valor :inscricao :respostas />).
// 1) CPF (o Asaas emite a cobrança no nome da pessoa) e o servidor conclui a
//    inscrição com as respostas; 2) Pix (QR Code e copia e cola) ou cartão na
//    página segura do Asaas. A tela confere sozinha se o pagamento caiu (a cada
//    4 s, 15 s em segundo plano e na volta para a aba) e, pago, emite `pago`
//    com o ingresso. `respostas` null: a pessoa voltou depois de já ter
//    respondido (a inscrição espera o pagamento) e a tela vai direto ao Pix.
// Fica dentro de <FormularioPalco> (cores --cor-forte e --cor-suave da palestra).
import type { IngressoNovoPalestra, PagamentoPalestra } from '#shared/types/palestras'

const props = defineProps<{
  titulo: string
  valor: number
  inscricao: { id: string, chave: string }
  respostas: Record<string, unknown> | null
}>()
const emit = defineEmits<{
  pago: [ingresso: IngressoNovoPalestra]
  /** O servidor recusou uma resposta: a página volta para a pergunta. */
  respostasComErro: [erros: Record<string, string>]
  /** A inscrição sumiu, lotou ou fechou: a página volta ao começo. */
  recomecar: [mensagem: string, status: number]
  voltar: []
}>()

type Fase = 'cpf' | 'carregando' | 'pagar'
const fase = ref<Fase>(props.respostas === null ? 'carregando' : 'cpf')
const cpf = ref('')
const erroCpf = ref('')
const erro = ref('')
const enviando = ref(false)
const pix = ref<CobrancaPix | null>(null)
const meio = ref<'pix' | 'cartao'>('pix')
const valorTexto = computed(() => formatarMoeda(props.valor))
const campoCpf = ref<HTMLInputElement | null>(null)

const corpo = () => ({ id: props.inscricao.id, chave: props.inscricao.chave })

function digitarCpf(evento: Event) {
  const alvo = evento.target as HTMLInputElement
  const formatado = formatarCpf(alvo.value)
  if (formatado !== alvo.value) alvo.value = formatado
  cpf.value = formatado
  erroCpf.value = ''
  erro.value = ''
}

/** Resposta do servidor: pago vira ingresso; senão, mostra o Pix. */
function receber(p: PagamentoPalestra) {
  if (p.pago) {
    avisarPago(p)
    return
  }
  pix.value = p.pix ?? null
  fase.value = 'pagar'
  ligarConferencia()
}

function tratarErro(e: unknown, padrao: string) {
  const falha = e as { statusCode?: number, data?: { data?: { erros?: Record<string, string> } } }
  const erros = falha.data?.data?.erros ?? {}
  const mensagem = mensagemDoErro(e, padrao)
  if (erros.cpf) {
    erroCpf.value = erros.cpf
    fase.value = 'cpf'
    void nextTick(() => campoCpf.value?.focus())
    return
  }
  const outros = Object.fromEntries(Object.entries(erros).filter(([id]) => id !== 'cpf'))
  if (Object.keys(outros).length) {
    emit('respostasComErro', outros)
    return
  }
  if (falha.statusCode === 404 || falha.statusCode === 409 || falha.statusCode === 410) {
    emit('recomecar', mensagem, falha.statusCode)
    return
  }
  erro.value = mensagem
}

/** Passo 1: CPF e conclui a inscrição (o servidor já devolve o Pix). */
async function irParaPagamento() {
  if (enviando.value) return
  erro.value = ''
  const digitos = cpf.value.replace(/\D/g, '')
  if (digitos.length !== 11) {
    erroCpf.value = digitos ? 'O CPF tem 11 números. Confira e complete.' : 'Informe o seu CPF.'
    campoCpf.value?.focus()
    return
  }
  if (!cpfValido(digitos)) {
    erroCpf.value = 'Confira o CPF: algum número parece estar errado.'
    campoCpf.value?.focus()
    return
  }
  enviando.value = true
  try {
    const r = await $fetch<ConclusaoPalestra>('/api/p/concluir', {
      method: 'POST',
      body: { ...corpo(), respostas: props.respostas ?? {}, cpf: digitos }
    })
    // A equipe tirou o valor no meio do caminho: já veio o ingresso.
    if ('ingresso' in r) emit('pago', r)
    else receber(r.pagamento)
  } catch (e) {
    tratarErro(e, 'Não foi possível continuar agora. Confira sua internet e tente de novo.')
  } finally {
    enviando.value = false
  }
}

/** Gera (ou busca de novo) o Pix de quem já respondeu tudo. */
async function gerarPix() {
  if (enviando.value) return
  erro.value = ''
  enviando.value = true
  try {
    receber(await $fetch<PagamentoPalestra>('/api/p/pagamento', { method: 'POST', body: { ...corpo(), gerarPix: true } }))
  } catch (e) {
    if (fase.value === 'carregando') fase.value = 'pagar'
    tratarErro(e, 'Não foi possível gerar o Pix agora. Tente de novo em instantes.')
  } finally {
    enviando.value = false
  }
}

// ---- Cartão: página segura do Asaas em outra aba ----------------------------------------
const abrindo = ref(false)
const fatura = ref('')

async function pagarComCartao() {
  if (abrindo.value) return
  erro.value = ''
  abrindo.value = true
  // A aba abre já no clique (senão o navegador bloqueia) e recebe o endereço depois.
  const aba = window.open('', '_blank')
  if (aba) {
    aba.opener = null
    aba.document.title = 'Abrindo o pagamento…'
    aba.document.body.innerHTML = '<p style="font:15px system-ui,sans-serif;color:#475569;text-align:center;margin-top:40vh">Abrindo o pagamento seguro…</p>'
  }
  try {
    const r = await $fetch<{ url: string } | IngressoNovoPalestra & { pago: true }>('/api/p/pagamento/cartao', { method: 'POST', body: corpo() })
    if ('pago' in r) {
      aba?.close()
      avisarPago(r)
      return
    }
    fatura.value = r.url
    if (aba) aba.location.href = r.url
    else window.location.href = r.url
  } catch (e) {
    aba?.close()
    erro.value = mensagemDoErro(e, 'Não conseguimos abrir o pagamento com cartão agora. Tente de novo em instantes ou pague com Pix.')
  } finally {
    abrindo.value = false
  }
}

// ---- Confere sozinho se o pagamento caiu ------------------------------------------------
let proxima: ReturnType<typeof setTimeout> | undefined
let consultando = false
let ligado = false
let pago = false

function agendar() {
  clearTimeout(proxima)
  if (!ligado || pago) return
  proxima = setTimeout(verificar, document.visibilityState === 'visible' ? 4000 : 15000)
}

async function verificar() {
  clearTimeout(proxima)
  if (!ligado || consultando || pago) return
  consultando = true
  try {
    const r = await $fetch<PagamentoPalestra>('/api/p/pagamento', { method: 'POST', body: corpo() })
    if (r.pago) avisarPago(r)
  } catch {
    // Sem resposta agora: tenta de novo na próxima volta.
  } finally {
    consultando = false
  }
  agendar()
}

function avisarPago(r: IngressoNovoPalestra) {
  if (pago) return
  pago = true
  clearTimeout(proxima)
  emit('pago', { ingresso: r.ingresso, link_grupo: r.link_grupo })
}

function aoVoltar() {
  if (document.visibilityState === 'visible') void verificar()
}

function ligarConferencia() {
  if (ligado) return
  ligado = true
  agendar()
  document.addEventListener('visibilitychange', aoVoltar)
  window.addEventListener('focus', aoVoltar)
}

onMounted(() => {
  if (props.respostas === null) void gerarPix()
  else void nextTick(() => campoCpf.value?.focus())
})
onBeforeUnmount(() => {
  ligado = false
  clearTimeout(proxima)
  document.removeEventListener('visibilitychange', aoVoltar)
  window.removeEventListener('focus', aoVoltar)
})

const classeBotao = 'inline-flex h-14 items-center justify-center gap-2.5 rounded-2xl px-6 text-[18px] font-normal transition-[filter,transform,background-color,border-color] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[color:var(--cor-suave)] motion-safe:active:scale-[0.98] disabled:cursor-wait disabled:opacity-80'
const classePrincipal = `${classeBotao} bg-[color:var(--cor-forte)] bg-[image:var(--degrade)] text-white hover:brightness-110`
const classeSecundario = `${classeBotao} border border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50`
const classeLink = 'rounded text-[15px] text-[color:var(--cor-forte)] underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--cor-suave)]'
</script>

<template>
  <div class="cartao-site rounded-[28px] px-6 pb-9 pt-8 sm:px-12 sm:pb-11 sm:pt-11">
    <p class="inline-flex items-center gap-2 rounded-full bg-[color:var(--cor-fundo)] px-3 py-1 text-[13px] text-[color:var(--cor-forte)]">
      <i class="fa-solid fa-lock text-[11px]" aria-hidden="true" />
      Pagamento da inscrição
    </p>
    <h1 class="mt-4 text-[26px] font-semibold leading-tight tracking-tight text-slate-950 sm:text-[32px]">{{ titulo }}</h1>

    <div class="mt-5 flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/70 px-4 py-3.5 sm:px-5">
      <span class="text-[16px] text-slate-600">Valor da inscrição</span>
      <span class="whitespace-nowrap text-[24px] tabular-nums tracking-tight text-slate-950">{{ valorTexto }}</span>
    </div>

    <!-- 1) CPF -->
    <form v-if="fase === 'cpf'" class="mt-7" novalidate @submit.prevent="irParaPagamento">
      <h2 class="text-[21px] font-normal tracking-tight text-slate-950">Último passo: o pagamento</h2>
      <p class="mt-1 text-[15px] leading-snug text-slate-600">Pague com Pix ou cartão. O ingresso sai nesta tela assim que o pagamento for aprovado.</p>

      <div class="mt-5">
        <label for="palestra-cpf" class="mb-2 block text-[17px] font-medium leading-snug text-slate-900">
          Seu CPF <span class="text-red-600" aria-hidden="true">*</span><span class="sr-only">(obrigatório)</span>
        </label>
        <p id="palestra-cpf-ajuda" class="-mt-1 mb-2.5 text-[15px] leading-snug text-slate-600">A cobrança sai no seu nome. Usamos o CPF só para isso.</p>
        <input
          id="palestra-cpf"
          ref="campoCpf"
          :value="cpf"
          type="text"
          inputmode="numeric"
          autocomplete="off"
          enterkeyhint="go"
          placeholder="000.000.000-00"
          maxlength="14"
          :aria-invalid="erroCpf ? 'true' : undefined"
          :aria-describedby="erroCpf ? 'palestra-cpf-ajuda palestra-cpf-erro' : 'palestra-cpf-ajuda'"
          class="block h-14 w-full rounded-xl border bg-white px-4 text-[17px] tabular-nums text-slate-950 shadow-[0_1px_2px_rgb(15_23_42/0.05)] transition-[border-color,box-shadow] placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-4"
          :class="erroCpf ? 'border-red-600 focus-visible:ring-red-500/20' : 'border-slate-300 hover:border-slate-400 focus-visible:border-[color:var(--cor-forte)] focus-visible:ring-[color:var(--cor-suave)]'"
          @input="digitarCpf"
        >
        <p v-if="erroCpf" id="palestra-cpf-erro" class="mt-2 flex items-start gap-2 text-[15px] leading-snug text-red-700">
          <i class="fa-solid fa-circle-exclamation mt-[3px] shrink-0" aria-hidden="true" />
          {{ erroCpf }}
        </p>
      </div>

      <p
        v-if="erro"
        class="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[15px] leading-snug text-red-800"
        role="alert"
      >
        <i class="fa-solid fa-circle-exclamation mt-[3px] shrink-0" aria-hidden="true" />
        <span>{{ erro }}</span>
      </p>

      <button type="submit" class="mt-7 w-full" :class="classePrincipal" :disabled="enviando" :aria-busy="enviando || undefined">
        <span v-if="enviando" class="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" />
        <span>{{ enviando ? 'Gerando o pagamento...' : `Ir para o pagamento de ${valorTexto}` }}</span>
        <i v-if="!enviando" class="fa-solid fa-arrow-right text-[15px]" aria-hidden="true" />
      </button>
    </form>

    <!-- Buscando o Pix de quem voltou -->
    <div v-else-if="fase === 'carregando'" class="mt-8 flex flex-col items-center gap-3 py-8 text-[16px] text-slate-600" role="status">
      <span class="h-7 w-7 animate-spin rounded-full border-[3px] border-[color:var(--cor-forte)] border-t-transparent" aria-hidden="true" />
      Preparando o pagamento...
    </div>

    <!-- 2) Pix ou cartão -->
    <div v-else class="mt-7">
      <div class="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1" role="group" aria-label="Como você quer pagar">
        <button
          v-for="opcao in ([['pix', 'Pix', 'fa-brands fa-pix'], ['cartao', 'Cartão de crédito', 'fa-regular fa-credit-card']] as const)"
          :key="opcao[0]"
          type="button"
          class="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-3 text-[16px] transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[color:var(--cor-suave)]"
          :class="meio === opcao[0] ? 'bg-white text-slate-950 shadow-sm ring-1 ring-slate-900/5' : 'text-slate-600 hover:text-slate-900'"
          :aria-pressed="meio === opcao[0]"
          @click="meio = opcao[0]; erro = ''"
        >
          <i :class="opcao[2]" class="text-[15px]" aria-hidden="true" />
          {{ opcao[1] }}
        </button>
      </div>

      <div v-if="meio === 'pix'" class="mt-5">
        <InscricaoPixAsaas v-if="pix" :pix="pix" :valor="valor" assunto="inscrição" />
        <div v-else class="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-[15px] leading-snug text-amber-900" role="status">
          <p>Não conseguimos gerar o Pix agora. Tente de novo em instantes ou pague com cartão.</p>
          <button type="button" class="mt-3 w-full" :class="classeSecundario" :disabled="enviando" @click="gerarPix">
            <span v-if="enviando" class="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" aria-hidden="true" />
            <i v-else class="fa-solid fa-rotate-right text-[15px]" aria-hidden="true" />
            Gerar o Pix de novo
          </button>
        </div>
      </div>

      <div v-else class="mt-5">
        <p class="text-[16px] leading-relaxed text-slate-700">
          Você paga <span class="whitespace-nowrap tabular-nums">{{ valorTexto }}</span> à vista na página segura do Asaas, em outra aba. Depois, volte aqui: o ingresso aparece sozinho nesta tela.
        </p>
        <button type="button" class="mt-4 w-full" :class="classePrincipal" :disabled="abrindo" :aria-busy="abrindo || undefined" @click="pagarComCartao">
          <span v-if="abrindo" class="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" />
          <i v-else class="fa-regular fa-credit-card text-[16px]" aria-hidden="true" />
          {{ abrindo ? 'Abrindo...' : fatura ? 'Abrir o pagamento de novo' : 'Pagar com cartão' }}
          <span class="sr-only">(abre em outra aba)</span>
        </button>
        <div v-if="fatura" class="mt-3 flex items-start gap-3 rounded-lg bg-violet-50 px-3.5 py-2.5 text-violet-950 ring-1 ring-inset ring-violet-600/15" role="status">
          <span class="relative mt-1.5 flex h-2 w-2 shrink-0" aria-hidden="true">
            <span class="absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-75 motion-safe:animate-ping" />
            <span class="relative inline-flex h-2 w-2 rounded-full bg-violet-600" />
          </span>
          <p class="text-sm leading-snug">
            Aguardando o pagamento no cartão…
            <span class="block text-[13px] text-violet-900">Depois de pagar, volte para esta aba: o ingresso aparece sozinho.</span>
          </p>
        </div>
      </div>

      <p
        v-if="erro"
        class="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[15px] leading-snug text-red-800"
        role="alert"
      >
        <i class="fa-solid fa-circle-exclamation mt-[3px] shrink-0" aria-hidden="true" />
        <span>{{ erro }}</span>
      </p>
    </div>

    <div class="mt-6 text-center">
      <button type="button" :class="classeLink" @click="emit('voltar')">
        <i class="fa-solid fa-arrow-left mr-1.5 text-[12px]" aria-hidden="true" />
        Trocar nome ou WhatsApp
      </button>
    </div>
  </div>
</template>
