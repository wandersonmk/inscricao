<script setup lang="ts">
// Cartão de crédito pelo Asaas na confirmação da matrícula
// (<InscricaoCartaoAsaas :inscricao-id :cartao :valor @pago />). A pessoa
// escolhe as parcelas aqui e digita o cartão na fatura segura do Asaas, em
// outra aba. Quem confere se foi aprovado é a tela de confirmação.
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

const abrindo = ref(false)
const erro = ref('')
/** Fatura já aberta em outra aba (para abrir de novo se a pessoa fechar). */
const fatura = ref('')

async function pagar() {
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
    erro.value = 'Não conseguimos abrir o pagamento agora. Tente de novo em instantes ou pague com Pix.'
  } finally {
    abrindo.value = false
  }
}
</script>

<template>
  <section aria-labelledby="titulo-cartao-asaas">
    <h2 id="titulo-cartao-asaas" class="sr-only">Pagar com cartão de crédito</h2>

    <template v-if="!fatura">
      <template v-if="props.cartao.opcoes.length > 1">
        <AppSelect
          v-model="parcelas"
          site
          label="Em quantas vezes?"
          name="parcelas"
          :opcoes="opcoes"
          placeholder="Escolha as parcelas"
        />
        <p v-if="escolhida?.juros" class="mt-2 text-xs leading-relaxed text-slate-500">
          Com juros: o total de <span class="tabular-nums text-slate-700">{{ formatarMoeda(escolhida.total) }}</span> inclui as taxas do cartão.
        </p>
      </template>
      <p v-else class="text-sm text-slate-600">
        Pagamento à vista<template v-if="props.valor !== null"> de <span class="tabular-nums text-slate-900">{{ formatarMoeda(props.valor) }}</span></template> no cartão de crédito.
      </p>

      <button type="button" class="botao-site mt-4 h-12 w-full rounded-xl" :disabled="abrindo" @click="pagar">
        <i :class="abrindo ? 'fa-solid fa-circle-notch fa-spin' : 'fa-solid fa-lock'" class="text-sm" aria-hidden="true" />
        {{ abrindo ? 'Abrindo o pagamento…' : 'Pagar com cartão' }}
      </button>
      <p v-if="erro" role="alert" class="mt-2 text-sm text-red-600">{{ erro }}</p>
      <p class="mt-3 text-center text-xs leading-relaxed text-slate-500">
        Você digita o cartão na página segura do Asaas, em outra aba. Os dados do cartão não passam pelo nosso site.
      </p>
    </template>

    <template v-else>
      <div class="flex items-start gap-3 rounded-lg bg-violet-50/80 px-3 py-3 text-violet-900 ring-1 ring-inset ring-violet-600/10" role="status">
        <span class="relative mt-1.5 flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
          <span class="absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-75 motion-safe:animate-ping" />
          <span class="relative inline-flex h-2.5 w-2.5 rounded-full bg-violet-600" />
        </span>
        <p class="text-sm">
          Aguardando o pagamento no cartão…
          <span class="block text-xs text-violet-800/70">Abrimos a página segura do Asaas em outra aba. Depois de pagar, volte aqui: esta tela confirma sozinha.</span>
        </p>
      </div>
      <div class="mt-3 flex flex-col gap-2 sm:flex-row">
        <a
          :href="fatura"
          target="_blank"
          rel="noopener"
          class="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm text-slate-800 ring-1 ring-inset ring-slate-900/10 transition-colors hover:bg-slate-50"
        >
          <i class="fa-solid fa-arrow-up-right-from-square text-xs text-slate-500" aria-hidden="true" />
          Abrir o pagamento de novo
        </a>
        <button
          type="button"
          class="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm text-violet-700 transition-colors hover:bg-violet-50"
          @click="fatura = ''"
        >
          Trocar as parcelas
        </button>
      </div>
    </template>
  </section>
</template>
