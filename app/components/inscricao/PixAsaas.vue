<script setup lang="ts">
// Pix do Asaas na confirmação da matrícula (<InscricaoPixAsaas :pix :valor />):
// QR Code e copia e cola. Quem confere se o Pix caiu é a tela de confirmação
// (useConferirPagamento), que troca para a de boas-vindas.
const props = defineProps<{
  pix: CobrancaPix
  valor: number | null
}>()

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
onBeforeUnmount(() => clearTimeout(esperaCopia))

const validade = computed(() => (props.pix.expiraEm ? formatarDataHora(props.pix.expiraEm) : ''))
/** No celular a pessoa paga no mesmo aparelho: o QR Code fica escondido. */
const verQr = ref(false)
</script>

<template>
  <section aria-labelledby="titulo-pix-asaas">
    <h2 id="titulo-pix-asaas" class="sr-only">Pagar com Pix</h2>

    <div class="grid gap-5" :class="props.pix.qrCode ? 'sm:grid-cols-[176px_minmax(0,1fr)] sm:items-center' : ''">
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
    <div class="mt-4 flex items-start gap-3 rounded-lg bg-violet-50/80 px-3 py-3 text-violet-900 ring-1 ring-inset ring-violet-600/10" role="status">
      <span class="relative mt-1.5 flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
        <span class="absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-75 motion-safe:animate-ping" />
        <span class="relative inline-flex h-2.5 w-2.5 rounded-full bg-violet-600" />
      </span>
      <p class="text-sm">
        Aguardando o pagamento…
        <span class="block text-xs text-violet-800/70">Assim que o Pix cair, sua matrícula é confirmada aqui.<template v-if="validade"> O código vale até {{ validade }}.</template></span>
      </p>
    </div>
  </section>
</template>
