<script setup lang="ts">
// Pix direto do curso, na tela de confirmação da matrícula
// (<InscricaoPagamentoPix :chave :titular :whatsapp :valor :curso :nome />).
// Em passos numerados: copiar a chave → pagar no banco → (depois de copiar)
// mandar o comprovante para a equipe pelo WhatsApp.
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
      <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-600/20" aria-hidden="true">
        <i class="fa-brands fa-pix text-sm" />
      </span>
      <h2 id="titulo-pix" class="text-[15px] font-medium text-slate-950">Pagar com a chave Pix</h2>
    </div>

    <ol class="mt-4 space-y-3.5">
      <li class="flex gap-2.5">
        <span class="numero" aria-hidden="true">1</span>
        <div class="min-w-0 flex-1">
          <p class="text-[15px] leading-snug text-slate-900">Copie a chave Pix.</p>
          <div class="mt-2 rounded-lg bg-slate-50 px-3 py-2 ring-1 ring-inset ring-slate-900/10">
            <span v-if="/^\d{14}$/.test(props.chave)" class="block text-[13px] text-slate-600">CNPJ</span>
            <span class="select-all break-all font-mono text-sm text-slate-950">{{ formatarChavePix(props.chave) }}</span>
          </div>
          <InscricaoBotaoCopiar
            :texto="props.chave"
            rotulo="Copiar chave Pix"
            depois="Pronto! Agora siga o passo 2."
            class="mt-2.5"
            @copiado="liberado = true"
          />
        </div>
      </li>
      <li class="flex gap-2.5">
        <span class="numero" aria-hidden="true">2</span>
        <div class="min-w-0 flex-1 text-[15px] leading-snug text-slate-900">
          <p>
            Abra o app do seu banco, entre em <span class="font-medium">Pix</span>, cole a chave e pague<template v-if="props.valor !== null"> <span class="whitespace-nowrap font-medium tabular-nums">{{ formatarMoeda(props.valor) }}</span></template>.
          </p>
          <p v-if="props.titular" class="mt-1 text-[13px] text-slate-700">
            Confira se quem recebe é <span class="text-slate-950">{{ props.titular }}</span>.
          </p>
        </div>
      </li>
      <Transition
        enter-active-class="transition duration-300 ease-out motion-reduce:transition-none"
        enter-from-class="-translate-y-1 opacity-0"
      >
        <li v-if="liberado && linkComprovante" class="flex gap-2.5">
          <span class="numero" aria-hidden="true">3</span>
          <div class="min-w-0 flex-1">
            <p class="text-[15px] leading-snug text-slate-900">Depois de pagar, envie o comprovante para a nossa equipe.</p>
            <a
              :href="linkComprovante"
              target="_blank"
              rel="noopener"
              class="mt-2.5 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl py-2 text-center leading-snug bg-[#128C7E] px-3 text-[15px] text-white shadow-[0_8px_20px_-8px_rgb(18_140_126/0.7)] transition-colors hover:bg-[#0f7a6e]"
            >
              <i class="fa-brands fa-whatsapp text-lg" aria-hidden="true" />
              Enviar comprovante pelo WhatsApp
            </a>
          </div>
        </li>
      </Transition>
    </ol>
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
