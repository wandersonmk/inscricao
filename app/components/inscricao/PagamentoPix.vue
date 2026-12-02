<script setup lang="ts">
// Pix direto do curso, na tela de confirmação da matrícula
// (<InscricaoPagamentoPix :chave :titular :whatsapp :valor :curso :nome />).
// A pessoa copia a chave; depois de copiar aparece o botão do WhatsApp para
// mandar o comprovante para a equipe.
const props = defineProps<{
  chave: string
  /** Quem recebe (ex.: Agzap Systems): a pessoa confere antes de pagar. */
  titular?: string | null
  /** DDD + número da equipe. Sem número, não mostra o botão. */
  whatsapp: string | null
  valor: number | null
  curso: string | null
  nome: string
}>()

const { copiar } = useCopiar()
const copiada = ref(false)
const falhou = ref(false)
let espera: ReturnType<typeof setTimeout> | undefined

async function copiarChave() {
  const ok = await copiar(props.chave)
  falhou.value = !ok
  if (!ok) return
  copiada.value = true
  clearTimeout(espera)
  espera = setTimeout(() => { copiada.value = false }, 2500)
  liberado.value = true
}
onBeforeUnmount(() => clearTimeout(espera))

/** Depois da primeira cópia, o botão do WhatsApp fica na tela. */
const liberado = ref(false)

const linkComprovante = computed(() => {
  if (!props.whatsapp) return ''
  const partes = [
    `Olá! Sou ${props.nome} e fiz a matrícula${props.curso ? ` no ${props.curso}` : ''}.`,
    `Segue o comprovante do Pix${props.valor !== null ? ` de ${formatarMoeda(props.valor)}` : ''}.`
  ]
  return linkWhatsApp(props.whatsapp, partes.join(' '))
})
</script>

<template>
  <section class="rounded-xl bg-white p-4 text-left ring-1 ring-inset ring-slate-900/10 sm:p-5" aria-labelledby="titulo-pix">
    <div class="flex items-center gap-2.5">
      <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-600 ring-1 ring-inset ring-teal-600/15">
        <i class="fa-brands fa-pix text-sm" aria-hidden="true" />
      </span>
      <div>
        <h2 id="titulo-pix" class="text-sm font-medium text-slate-900">Pagar com a chave Pix</h2>
        <p class="text-xs text-slate-500">Copie a chave e pague no app do seu banco.</p>
      </div>
    </div>

    <div class="mt-4 flex flex-col gap-2 sm:flex-row sm:items-stretch">
      <div class="flex min-h-[2.75rem] min-w-0 flex-1 flex-col justify-center rounded-lg bg-slate-50 px-3 py-2 ring-1 ring-inset ring-slate-900/10">
        <span v-if="/^\d{14}$/.test(props.chave)" class="text-[11px] text-slate-500">CNPJ</span>
        <span class="break-all font-mono text-[13px] text-slate-800">{{ formatarChavePix(props.chave) }}</span>
      </div>
      <button
        type="button"
        class="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg px-4 text-sm transition-colors"
        :class="copiada
          ? 'bg-emerald-600 text-white'
          : 'bg-slate-900 text-white hover:bg-slate-800'"
        @click="copiarChave"
      >
        <i :class="copiada ? 'fa-solid fa-check' : 'fa-regular fa-copy'" class="text-[13px]" aria-hidden="true" />
        {{ copiada ? 'Chave copiada!' : 'Copiar chave Pix' }}
      </button>
    </div>
    <p v-if="props.titular" class="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
      <i class="fa-solid fa-building text-[10px] text-slate-400" aria-hidden="true" />
      Titular: <span class="text-slate-800">{{ props.titular }}</span>
    </p>
    <p class="sr-only" aria-live="polite">{{ copiada ? 'Chave Pix copiada' : falhou ? 'Não foi possível copiar. Selecione a chave e copie.' : '' }}</p>
    <p v-if="falhou" class="mt-2 text-xs text-red-600">Não deu para copiar. Selecione a chave acima e copie.</p>

    <Transition
      enter-active-class="transition duration-300 ease-out motion-reduce:transition-none"
      enter-from-class="-translate-y-1 opacity-0"
    >
      <div v-if="liberado && linkComprovante" class="mt-4 border-t border-dashed border-slate-200 pt-4">
        <p class="text-sm text-slate-600">Depois de pagar, envie o comprovante para a nossa equipe:</p>
        <a
          :href="linkComprovante"
          target="_blank"
          rel="noopener"
          class="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#25D366] px-3 text-sm text-white sm:text-[15px] shadow-[0_8px_20px_-8px_rgb(37_211_102/0.7)] transition-colors hover:bg-[#1ebe5b]"
        >
          <i class="fa-brands fa-whatsapp text-lg" aria-hidden="true" />
          Enviar comprovante pelo WhatsApp
        </a>
      </div>
    </Transition>
  </section>
</template>
