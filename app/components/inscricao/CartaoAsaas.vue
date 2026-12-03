<script setup lang="ts">
// Cartão de crédito na confirmação da matrícula
// (<InscricaoCartaoAsaas :inscricao-id :cartao :valor @pago />).
// Checkout transparente: a pessoa digita o cartão aqui mesmo e o servidor
// envia direto ao Asaas (nada do cartão fica guardado). CPF, endereço e
// telefone já vieram da matrícula; aqui só o cartão e o e-mail.
// Reserva: pagar na página segura do Asaas, em outra aba.
import {
  bandeiraDoCartao,
  formatarNumeroCartao,
  formatarValidade,
  validarCartaoDigitado
} from '#shared/utils/cartao'

const props = defineProps<{
  inscricaoId: string
  cartao: OpcaoCartao
  valor: number | null
}>()
const emit = defineEmits<{ pago: [situacao: SituacaoPagamento] }>()

// Começa na maior opção sem juros (a melhor para o aluno).
const semJuros = props.cartao.opcoes.filter(o => !o.juros)
const parcelas = ref(String((semJuros[semJuros.length - 1] ?? props.cartao.opcoes[0])?.parcelas ?? 1))
const opcoes = computed(() => props.cartao.opcoes.map((o) => {
  const parcela = formatarMoeda(o.total / o.parcelas)
  let rotulo = `${o.parcelas}x de ${parcela} sem juros`
  if (o.parcelas === 1) rotulo = `À vista: ${formatarMoeda(o.total)}`
  else if (o.juros) rotulo = `${o.parcelas}x de ${parcela} (total ${formatarMoeda(o.total)})`
  return { valor: String(o.parcelas), rotulo }
}))
const escolhida = computed(() => props.cartao.opcoes.find(o => String(o.parcelas) === parcelas.value))

// ---- Cartão -----------------------------------------------------------------
const dados = reactive<CartaoDigitado>({ numero: '', nome: '', validade: '', cvv: '', email: '', cpfTitular: '' })
const outroTitular = ref(false)
const erros = ref<ErrosCartao>({})
const erroGeral = ref('')
const enviando = ref(false)
const emAnalise = ref(false)

const bandeira = computed(() => bandeiraDoCartao(dados.numero))
const NOMES_BANDEIRA: Record<string, string> = {
  visa: 'Visa', mastercard: 'Mastercard', amex: 'American Express', elo: 'Elo',
  hipercard: 'Hipercard', diners: 'Diners', discover: 'Discover', jcb: 'JCB'
}
const tamanhoCvv = computed(() => (bandeira.value === 'amex' ? 4 : 3))

function soDigitos(limite: number) {
  return (v: string) => v.replace(/\D/g, '').slice(0, limite)
}
const formatarCvv = computed(() => soDigitos(tamanhoCvv.value))

// Some o erro do campo assim que a pessoa corrige.
watch(dados, () => {
  if (!Object.keys(erros.value).length) return
  const agora = validarCartaoDigitado(dados, outroTitular.value)
  for (const campo of Object.keys(erros.value) as CampoCartao[]) {
    if (!agora[campo]) erros.value = { ...erros.value, [campo]: undefined }
  }
})

const formulario = ref<HTMLFormElement | null>(null)
function focarPrimeiroErro() {
  nextTick(() => formulario.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
}

async function pagar() {
  erroGeral.value = ''
  if (!outroTitular.value) dados.cpfTitular = ''
  const encontrados = validarCartaoDigitado(dados, outroTitular.value)
  erros.value = encontrados
  if (Object.keys(encontrados).length) {
    focarPrimeiroErro()
    return
  }
  enviando.value = true
  try {
    const r = await $fetch<RespostaCartaoDireto>(`/api/pagamentos/${props.inscricaoId}/cartao-direto`, {
      method: 'POST',
      body: { token: props.cartao.token, parcelas: Number(parcelas.value), cartao: { ...dados } } satisfies PedidoCartaoDireto,
      timeout: 70_000,
      retry: 0
    })
    // Deu certo: tira o cartão da memória da tela.
    Object.assign(dados, { numero: '', nome: '', validade: '', cvv: '', cpfTitular: '' })
    if ('pago' in r) emit('pago', r.pago)
    else emAnalise.value = true
  } catch (erro) {
    const e = erro as { data?: { statusMessage?: string, data?: { erros?: ErrosCartao } }, statusMessage?: string }
    // CVV nunca fica na tela depois de uma tentativa.
    dados.cvv = ''
    if (e?.data?.data?.erros) {
      erros.value = e.data.data.erros
      focarPrimeiroErro()
    } else {
      erroGeral.value = e?.data?.statusMessage || 'Não conseguimos falar com o cartão agora. Tente de novo em instantes ou pague com Pix.'
    }
  } finally {
    enviando.value = false
  }
}

// ---- Reserva: página segura do Asaas ------------------------------------------
const abrindo = ref(false)
const fatura = ref('')
async function pagarNaPaginaDoAsaas() {
  erroGeral.value = ''
  abrindo.value = true
  // A aba abre já no clique (senão o navegador bloqueia) e recebe o endereço depois.
  const aba = window.open('', '_blank')
  if (aba) {
    aba.opener = null
    aba.document.title = 'Abrindo o pagamento…'
    aba.document.body.innerHTML = '<p style="font:15px system-ui,sans-serif;color:#475569;text-align:center;margin-top:40vh">Abrindo o pagamento seguro…</p>'
  }
  try {
    const r = await $fetch<{ url: string } | { pago: SituacaoPagamento }>(`/api/pagamentos/${props.inscricaoId}/cartao`, {
      method: 'POST',
      body: { token: props.cartao.token, parcelas: Number(parcelas.value) }
    })
    if ('pago' in r) {
      aba?.close()
      emit('pago', r.pago)
      return
    }
    fatura.value = r.url
    if (aba) aba.location.href = r.url
    else window.location.href = r.url
  } catch {
    aba?.close()
    erroGeral.value = 'Não conseguimos abrir a página do Asaas agora. Tente de novo em instantes ou pague com Pix.'
  } finally {
    abrindo.value = false
  }
}
</script>

<template>
  <section aria-labelledby="titulo-cartao-asaas">
    <h2 id="titulo-cartao-asaas" class="sr-only">Pagar com cartão de crédito</h2>

    <!-- Aprovado e em análise do Asaas -->
    <div v-if="emAnalise" class="flex items-start gap-3 rounded-lg bg-violet-50 px-3.5 py-3 text-violet-950 ring-1 ring-inset ring-violet-600/15" role="status">
      <span class="relative mt-1.5 flex h-2 w-2 shrink-0" aria-hidden="true">
        <span class="absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-75 motion-safe:animate-ping" />
        <span class="relative inline-flex h-2 w-2 rounded-full bg-violet-600" />
      </span>
      <p class="text-sm leading-snug">
        Pagamento enviado. O cartão está em análise de segurança.
        <span class="block text-[13px] text-violet-900">Pode levar alguns minutos. Esta tela confirma sozinha; não precisa pagar de novo.</span>
      </p>
    </div>

    <!-- Fatura do Asaas aberta em outra aba (reserva) -->
    <div v-else-if="fatura">
      <div class="flex items-start gap-3 rounded-lg bg-violet-50 px-3.5 py-2.5 text-violet-950 ring-1 ring-inset ring-violet-600/15" role="status">
        <span class="relative mt-1.5 flex h-2 w-2 shrink-0" aria-hidden="true">
          <span class="absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-75 motion-safe:animate-ping" />
          <span class="relative inline-flex h-2 w-2 rounded-full bg-violet-600" />
        </span>
        <p class="text-sm leading-snug">
          Aguardando o pagamento no cartão…
          <span class="block text-[13px] text-violet-900">Abrimos a página segura do Asaas em outra aba. Depois de pagar, volte aqui: esta tela confirma sozinha.</span>
        </p>
      </div>
      <div class="mt-3 flex flex-col gap-2 sm:flex-row">
        <a :href="fatura" target="_blank" rel="noopener" class="botao-claro flex-1">
          <i class="fa-solid fa-arrow-up-right-from-square text-xs text-slate-600" aria-hidden="true" />
          Abrir o pagamento de novo
        </a>
        <button type="button" class="botao-claro flex-1 text-violet-700" @click="fatura = ''">
          Digitar o cartão aqui
        </button>
      </div>
    </div>

    <form v-else ref="formulario" class="space-y-3.5" novalidate autocomplete="on" @submit.prevent="pagar">
      <InscricaoCampoSelecao
        v-if="props.cartao.opcoes.length > 1"
        v-model="parcelas"
        label="Parcelas"
        name="parcelas"
        :opcoes="opcoes"
        placeholder="Escolha as parcelas"
      />

      <div>
        <InscricaoCampo
          v-model="dados.numero"
          label="Número do cartão"
          name="cc-number"
          autocomplete="cc-number"
          inputmode="numeric"
          enterkeyhint="next"
          placeholder="0000 0000 0000 0000"
          :maxlength="23"
          :formatar="formatarNumeroCartao"
          :erro="erros.numero"
        />
        <p v-if="bandeira && !erros.numero" class="mt-1 text-[13px] text-slate-600">
          <i class="fa-solid fa-circle-check mr-1 text-[11px] text-emerald-600" aria-hidden="true" />{{ NOMES_BANDEIRA[bandeira] }}
        </p>
      </div>

      <InscricaoCampo
        v-model="dados.nome"
        label="Nome impresso no cartão"
        name="cc-name"
        autocomplete="cc-name"
        autocapitalize="characters"
        enterkeyhint="next"
        placeholder="Como está no cartão"
        :maxlength="100"
        :erro="erros.nome"
      />

      <div class="grid grid-cols-2 gap-3">
        <InscricaoCampo
          v-model="dados.validade"
          label="Validade"
          name="cc-exp"
          autocomplete="cc-exp"
          inputmode="numeric"
          enterkeyhint="next"
          placeholder="MM/AA"
          :maxlength="5"
          :formatar="formatarValidade"
          :erro="erros.validade"
        />
        <InscricaoCampo
          v-model="dados.cvv"
          label="Código (CVV)"
          name="cc-csc"
          type="password"
          autocomplete="cc-csc"
          inputmode="numeric"
          enterkeyhint="next"
          :placeholder="tamanhoCvv === 4 ? '0000' : '000'"
          :maxlength="tamanhoCvv"
          :formatar="formatarCvv"
          :erro="erros.cvv"
        />
      </div>

      <InscricaoCampo
        v-model="dados.email"
        label="Seu e-mail"
        name="email"
        type="email"
        autocomplete="email"
        inputmode="email"
        autocapitalize="off"
        enterkeyhint="done"
        placeholder="nome@email.com"
        :maxlength="200"
        :erro="erros.email"
      />

      <label class="flex cursor-pointer items-center gap-2.5 text-[15px] text-slate-800">
        <input v-model="outroTitular" type="checkbox" class="h-5 w-5 shrink-0 cursor-pointer accent-violet-600">
        O cartão é de outra pessoa
      </label>
      <InscricaoCampo
        v-if="outroTitular"
        v-model="dados.cpfTitular"
        label="CPF de quem é o cartão"
        name="cpf-titular"
        inputmode="numeric"
        placeholder="000.000.000-00"
        :maxlength="14"
        :formatar="formatarCpf"
        :erro="erros.cpfTitular"
      />

      <p v-if="erroGeral" role="alert" class="flex items-start gap-1.5 rounded-lg bg-red-50 px-3 py-2.5 text-sm leading-snug text-red-800 ring-1 ring-inset ring-red-600/15">
        <i class="fa-solid fa-circle-exclamation mt-[3px] shrink-0 text-[13px]" aria-hidden="true" />
        <span>{{ erroGeral }}</span>
      </p>

      <button type="submit" class="botao-site botao-escuro h-12 w-full rounded-xl px-4 text-base" :disabled="enviando">
        <i :class="enviando ? 'fa-solid fa-circle-notch fa-spin' : 'fa-solid fa-lock'" class="text-sm" aria-hidden="true" />
        <template v-if="enviando">Processando o pagamento…</template>
        <template v-else>
          Pagar {{ formatarMoeda(escolhida?.total ?? props.valor) }}<template v-if="escolhida && escolhida.parcelas > 1"> em {{ escolhida.parcelas }}x</template>
        </template>
      </button>
      <p v-if="escolhida?.juros" class="-mt-1.5 text-center text-[13px] text-slate-600">O total inclui as taxas do parcelamento.</p>

      <p class="flex items-start justify-center gap-1.5 text-center text-[13px] leading-relaxed text-slate-600">
        <i class="fa-solid fa-lock mt-[3px] text-[11px] text-emerald-600" aria-hidden="true" />
        <span>Os dados vão protegidos direto para o Asaas. Não guardamos o seu cartão.</span>
      </p>
      <p class="text-center">
        <button
          type="button"
          class="text-[13px] text-slate-600 underline decoration-slate-300 underline-offset-2 transition-colors hover:text-violet-700"
          :disabled="abrindo"
          @click="pagarNaPaginaDoAsaas"
        >
          {{ abrindo ? 'Abrindo…' : 'Prefere pagar na página do Asaas?' }}
        </button>
      </p>
    </form>
  </section>
</template>

<style scoped>
.botao-claro {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  border-radius: 0.75rem;
  background: #fff;
  padding: 0 1rem;
  font-size: 0.875rem;
  color: theme('colors.slate.800');
  box-shadow: inset 0 0 0 1px rgb(15 23 42 / 0.15);
  transition: background-color 0.15s;
}
.botao-claro:hover {
  background: theme('colors.slate.50');
}
</style>
