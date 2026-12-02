<script setup lang="ts">
// Pix da Woovi na confirmação da matrícula
// (<InscricaoPixWoovi :inscricao-id :pix :valor @pago />). Mostra o QR Code e
// o copia e cola e pergunta ao servidor, de tempos em tempos, se o Pix caiu.
// Pago: avisa a tela (@pago), que troca para a de boas-vindas.
const props = defineProps<{
  inscricaoId: string
  pix: CobrancaPix
  valor: number | null
}>()
const emit = defineEmits<{ pago: [] }>()

// Copiar o código
const { copiar } = useCopiar()
const copiado = ref(false)
const falhou = ref(false)
let esperaCopia: ReturnType<typeof setTimeout> | undefined

async function copiarCodigo() {
  const ok = await copiar(props.pix.brCode)
  falhou.value = !ok
  if (!ok) return
  copiado.value = true
  clearTimeout(esperaCopia)
  esperaCopia = setTimeout(() => { copiado.value = false }, 2500)
}

// Conferir o pagamento: a cada 4 s com a tela aberta, 15 s em segundo plano e
// na hora em que a pessoa volta do app do banco.
const estado = ref<StatusPagamentoPix>('aguardando')
let proxima: ReturnType<typeof setTimeout> | undefined
let consultando = false

function agendar() {
  clearTimeout(proxima)
  proxima = setTimeout(verificar, document.visibilityState === 'visible' ? 4000 : 15000)
}

async function verificar() {
  clearTimeout(proxima)
  if (consultando || estado.value !== 'aguardando') return
  consultando = true
  try {
    const r = await $fetch<{ status: StatusPagamentoPix }>(`/api/pagamentos/${props.inscricaoId}`)
    estado.value = r.status
  } catch {
    // Sem resposta agora: tenta de novo na próxima volta.
  } finally {
    consultando = false
  }
  if (estado.value === 'pago') emit('pago')
  else if (estado.value === 'aguardando') agendar()
}

function aoVoltar() {
  if (document.visibilityState === 'visible') verificar()
}

onMounted(() => {
  agendar()
  document.addEventListener('visibilitychange', aoVoltar)
})
onBeforeUnmount(() => {
  clearTimeout(proxima)
  clearTimeout(esperaCopia)
  document.removeEventListener('visibilitychange', aoVoltar)
})

const validade = computed(() => (props.pix.expiraEm ? formatarDataHora(props.pix.expiraEm) : ''))
/** No celular a pessoa paga no mesmo aparelho: o QR Code fica escondido. */
const verQr = ref(false)
</script>

<template>
  <section class="rounded-xl bg-white p-4 text-left ring-1 ring-inset ring-slate-900/10 sm:p-6" aria-labelledby="titulo-pix-woovi">
    <div class="flex items-center gap-3">
      <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-600 ring-1 ring-inset ring-teal-600/15">
        <i class="fa-brands fa-pix" aria-hidden="true" />
      </span>
      <div class="min-w-0">
        <h2 id="titulo-pix-woovi" class="text-[15px] font-medium text-slate-900">Pague com Pix</h2>
        <p class="text-xs text-slate-500">Aprovação na hora: sua matrícula é confirmada sozinha.</p>
      </div>
    </div>

    <div class="mt-5 grid gap-5" :class="props.pix.qrCode ? 'sm:grid-cols-[176px_minmax(0,1fr)] sm:items-center' : ''">
      <div v-if="props.pix.qrCode" :class="verQr ? 'flex' : 'hidden sm:flex'" class="justify-center">
        <div class="rounded-xl bg-white p-2 shadow-sm ring-1 ring-inset ring-slate-900/10">
          <img :src="props.pix.qrCode" alt="QR Code do Pix da matrícula" width="160" height="160" class="h-40 w-40">
        </div>
      </div>
      <ol class="space-y-3 text-sm text-slate-600">
        <li class="flex gap-3">
          <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-50 text-xs text-violet-700 ring-1 ring-inset ring-violet-600/15">1</span>
          <span>Abra o app do seu banco e escolha <span class="text-slate-900">Pix</span>.</span>
        </li>
        <li class="flex gap-3">
          <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-50 text-xs text-violet-700 ring-1 ring-inset ring-violet-600/15">2</span>
          <span><span v-if="props.pix.qrCode" class="hidden sm:inline">Leia o QR Code ou use </span><span :class="props.pix.qrCode ? 'sm:hidden' : ''">Use </span>o <span class="text-slate-900">Pix copia e cola</span> com o código abaixo.</span>
        </li>
        <li class="flex gap-3">
          <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-50 text-xs text-violet-700 ring-1 ring-inset ring-violet-600/15">3</span>
          <span>Confira o valor<template v-if="props.valor !== null"> de <span class="tabular-nums text-slate-900">{{ formatarMoeda(props.valor) }}</span></template> e pague. Esta tela atualiza sozinha.</span>
        </li>
      </ol>
    </div>

    <div class="mt-5 rounded-lg bg-slate-50 px-3 py-2.5 ring-1 ring-inset ring-slate-900/10">
      <span class="text-[11px] text-slate-500">Pix copia e cola</span>
      <p class="mt-0.5 line-clamp-2 break-all font-mono text-xs text-slate-700">{{ props.pix.brCode }}</p>
    </div>
    <button
      type="button"
      class="botao-site mt-3 h-12 w-full rounded-xl"
      :class="{ '!bg-emerald-600': copiado }"
      :disabled="estado !== 'aguardando'"
      @click="copiarCodigo"
    >
      <i :class="copiado ? 'fa-solid fa-check' : 'fa-regular fa-copy'" class="text-sm" aria-hidden="true" />
      {{ copiado ? 'Código copiado!' : 'Copiar código Pix' }}
    </button>
    <p class="sr-only" aria-live="polite">{{ copiado ? 'Código Pix copiado' : '' }}</p>
    <p v-if="falhou" class="mt-2 text-xs text-red-600">Não deu para copiar. Toque no código acima, selecione e copie.</p>
    <button
      v-if="props.pix.qrCode"
      type="button"
      class="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 text-sm text-violet-700 sm:hidden"
      :aria-expanded="verQr"
      @click="verQr = !verQr"
    >
      <i class="fa-solid fa-qrcode text-xs" aria-hidden="true" />
      {{ verQr ? 'Esconder o QR Code' : 'Pagar com outro celular (QR Code)' }}
    </button>

    <!-- Andamento -->
    <div
      class="mt-4 flex items-start gap-3 rounded-lg px-3 py-3"
      :class="estado === 'expirado' ? 'bg-red-50 text-red-800 ring-1 ring-inset ring-red-600/15' : 'bg-violet-50/80 text-violet-900 ring-1 ring-inset ring-violet-600/10'"
      role="status"
      aria-live="polite"
    >
      <template v-if="estado === 'expirado'">
        <i class="fa-solid fa-circle-exclamation mt-0.5 text-sm" aria-hidden="true" />
        <p class="text-sm">Este código Pix expirou. Recarregue a página e faça a matrícula de novo para gerar outro.</p>
      </template>
      <template v-else>
        <span class="relative mt-1.5 flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
          <span class="absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-75 motion-safe:animate-ping" />
          <span class="relative inline-flex h-2.5 w-2.5 rounded-full bg-violet-600" />
        </span>
        <p class="text-sm">
          Aguardando o pagamento…
          <span class="block text-xs text-violet-800/70">Assim que o Pix cair, sua matrícula é confirmada aqui.<template v-if="validade"> O código vale até {{ validade }}.</template></span>
        </p>
      </template>
    </div>
  </section>
</template>
