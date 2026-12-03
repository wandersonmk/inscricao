<script setup lang="ts">
// Pix do Asaas na confirmação da matrícula (<InscricaoPixAsaas :pix :valor />)
// e no pagamento da palestra paga (assunto="inscrição"):
// QR Code e copia e cola. Quem confere se o Pix caiu é a tela de confirmação
// (useConferirPagamento), que troca para a de boas-vindas.
// Celular: a pessoa paga no mesmo aparelho, então o passo 1 é copiar o código
// (o QR Code fica escondido, para quem quiser pagar com outro celular).
// Computador: QR Code grande ao lado dos passos; copiar fica logo abaixo.
const props = withDefaults(defineProps<{
  pix: CobrancaPix
  valor: number | null
  /** O que o Pix confirma (nos textos da tela). */
  assunto?: 'matrícula' | 'inscrição'
}>(), { assunto: 'matrícula' })

const validade = computed(() => (props.pix.expiraEm ? formatarDataHora(props.pix.expiraEm) : ''))
const valorTexto = computed(() => (props.valor !== null ? formatarMoeda(props.valor) : ''))
const verQr = ref(false)
</script>

<template>
  <section aria-labelledby="titulo-pix-asaas">
    <h2 id="titulo-pix-asaas" class="sr-only">Pagar com Pix</h2>

    <!-- Celular: copiar primeiro -->
    <ol class="space-y-3.5 sm:hidden">
      <li class="flex gap-2.5">
        <span class="numero" aria-hidden="true">1</span>
        <div class="min-w-0 flex-1">
          <p class="text-[15px] leading-snug text-slate-900">Toque no botão para copiar o código do Pix.</p>
          <InscricaoBotaoCopiar :texto="props.pix.brCode" depois="Pronto! Agora siga o passo 2." class="mt-2.5" />
        </div>
      </li>
      <li class="flex gap-2.5">
        <span class="numero" aria-hidden="true">2</span>
        <p class="text-[15px] leading-snug text-slate-900">
          Abra o app do seu banco, entre em <span class="font-medium">Pix</span> e escolha <span class="font-medium">Pix Copia e Cola</span>.
        </p>
      </li>
      <li class="flex gap-2.5">
        <span class="numero" aria-hidden="true">3</span>
        <p class="text-[15px] leading-snug text-slate-900">
          Cole o código, confira o valor<template v-if="valorTexto"> de <span class="whitespace-nowrap font-medium tabular-nums">{{ valorTexto }}</span></template> e confirme.
        </p>
      </li>
    </ol>

    <!-- Computador: QR Code grande e os passos ao lado -->
    <div class="hidden gap-5 sm:grid" :class="props.pix.qrCode ? 'sm:grid-cols-[192px_minmax(0,1fr)] sm:items-center' : ''">
      <div v-if="props.pix.qrCode" class="rounded-xl bg-white p-2 shadow-sm ring-1 ring-inset ring-slate-900/10">
        <img :src="props.pix.qrCode" :alt="`QR Code do Pix da ${props.assunto}`" width="176" height="176" class="h-44 w-44">
      </div>
      <ol class="space-y-3">
        <li class="flex gap-2.5">
          <span class="numero" aria-hidden="true">1</span>
          <p class="text-[15px] leading-snug text-slate-900">Abra o app do seu banco no celular e entre em <span class="font-medium">Pix</span>.</p>
        </li>
        <li class="flex gap-2.5">
          <span class="numero" aria-hidden="true">2</span>
          <p v-if="props.pix.qrCode" class="text-[15px] leading-snug text-slate-900">
            Escolha <span class="font-medium">pagar com QR Code</span> e aponte a câmera para o código ao lado.
          </p>
          <p v-else class="text-[15px] leading-snug text-slate-900">
            Escolha <span class="font-medium">Pix Copia e Cola</span> e cole o código que você copiar abaixo.
          </p>
        </li>
        <li class="flex gap-2.5">
          <span class="numero" aria-hidden="true">3</span>
          <p class="text-[15px] leading-snug text-slate-900">
            Confira o valor<template v-if="valorTexto"> de <span class="whitespace-nowrap font-medium tabular-nums">{{ valorTexto }}</span></template> e confirme.
          </p>
        </li>
      </ol>
    </div>
    <div class="mt-4 hidden sm:block">
      <p v-if="props.pix.qrCode" class="mb-2 text-sm text-slate-700">Prefere o Pix Copia e Cola?</p>
      <InscricaoBotaoCopiar :texto="props.pix.brCode" depois="Pronto! Agora cole o código no app do seu banco." />
    </div>

    <!-- O código, para copiar à mão se o botão não funcionar -->
    <div class="mt-3 rounded-lg bg-slate-50 px-3 py-2 ring-1 ring-inset ring-slate-900/10">
      <span class="text-[13px] text-slate-600">Código do Pix Copia e Cola</span>
      <p class="line-clamp-2 select-all break-all font-mono text-xs text-slate-800">{{ props.pix.brCode }}</p>
    </div>

    <!-- Celular: QR Code só se pedir (para pagar com outro aparelho) -->
    <template v-if="props.pix.qrCode">
      <button
        type="button"
        class="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-3 text-sm text-violet-700 transition-colors hover:bg-violet-50 sm:hidden"
        :aria-expanded="verQr"
        @click="verQr = !verQr"
      >
        <i class="fa-solid fa-qrcode text-xs" aria-hidden="true" />
        {{ verQr ? 'Esconder o QR Code' : 'Vai pagar com outro celular? Ver QR Code' }}
      </button>
      <div v-if="verQr" class="mt-2 flex justify-center sm:hidden">
        <div class="rounded-xl bg-white p-2 shadow-sm ring-1 ring-inset ring-slate-900/10">
          <img :src="props.pix.qrCode" :alt="`QR Code do Pix da ${props.assunto}`" width="208" height="208" class="h-52 w-52">
        </div>
      </div>
    </template>

    <!-- Andamento -->
    <div class="mt-3 flex items-start gap-3 rounded-lg bg-violet-50 px-3.5 py-2.5 text-violet-950 ring-1 ring-inset ring-violet-600/15" role="status">
      <span class="relative mt-1.5 flex h-2 w-2 shrink-0" aria-hidden="true">
        <span class="absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-75 motion-safe:animate-ping" />
        <span class="relative inline-flex h-2 w-2 rounded-full bg-violet-600" />
      </span>
      <p class="text-sm leading-snug">
        Aguardando o pagamento…
        <span class="block text-[13px] text-violet-900">Assim que o Pix cair, sua {{ props.assunto }} é confirmada nesta tela.<template v-if="validade"> O código vale até {{ validade }}.</template></span>
      </p>
    </div>
  </section>
</template>

<style scoped>
/* Número de cada passo: bolinha violeta, bem visível. */
.numero {
  display: flex;
  height: 1.375rem;
  width: 1.375rem;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  background: theme('colors.violet.600');
  color: #fff;
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}
</style>
