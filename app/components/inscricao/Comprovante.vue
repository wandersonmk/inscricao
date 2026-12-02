<script setup lang="ts">
// Comprovante de inscrição na tela de parabéns (<InscricaoComprovante :dados
// :link-whatsapp />): prévia da imagem e dois passos, 1) baixar (ou
// compartilhar, no celular) e 2) enviar para a equipe pelo WhatsApp, que
// precisa dele para dar andamento ao contrato.
import type { DadosComprovante } from '~/utils/comprovante'

const props = defineProps<{
  dados: DadosComprovante
  /** Conversa com a equipe já com a mensagem pronta. Vazio: sem o passo 2. */
  linkWhatsapp: string
}>()

const url = ref('')
const arquivo = shallowRef<File | null>(null)
const falhou = ref(false)
const podeCompartilhar = ref(false)
const baixado = ref(false)

const primeiro = props.dados.nome.trim().split(/\s+/)[0] ?? ''
const nomeArquivo = `comprovante-inscricao-${chaveDeBusca(primeiro).replace(/[^a-z0-9]+/g, '') || 'agzap'}-${props.dados.numero}.png`

onMounted(async () => {
  try {
    const blob = await gerarComprovante(props.dados)
    url.value = URL.createObjectURL(blob)
    arquivo.value = new File([blob], nomeArquivo, { type: 'image/png' })
    podeCompartilhar.value = typeof navigator.canShare === 'function' && navigator.canShare({ files: [arquivo.value] })
  } catch {
    falhou.value = true
  }
})
onBeforeUnmount(() => {
  if (url.value) URL.revokeObjectURL(url.value)
})

async function compartilhar() {
  if (!arquivo.value) return
  try {
    await navigator.share({ files: [arquivo.value], title: 'Comprovante de inscrição' })
    baixado.value = true
  } catch { /* a pessoa fechou a janela de compartilhar */ }
}
</script>

<template>
  <section class="rounded-2xl bg-white p-4 text-left ring-1 ring-inset ring-slate-900/10 sm:p-5" aria-labelledby="titulo-comprovante">
    <div class="flex items-center gap-2.5">
      <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-600/15" aria-hidden="true">
        <i class="fa-solid fa-file-invoice text-sm" />
      </span>
      <h2 id="titulo-comprovante" class="text-[15px] font-medium text-slate-950">Seu comprovante de inscrição</h2>
    </div>
    <p class="mt-2 text-sm leading-relaxed text-slate-600">
      {{ props.linkWhatsapp
        ? 'Baixe e envie para a nossa equipe no WhatsApp. Com ele, a gente já dá andamento ao seu contrato.'
        : 'Baixe e guarde. A nossa equipe vai falar com você para dar andamento ao seu contrato.' }}
    </p>

    <p v-if="falhou" class="mt-4 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-900 ring-1 ring-inset ring-amber-600/20" role="status">
      Não deu para gerar o comprovante neste navegador. Tire um print desta tela e envie para a equipe.
    </p>

    <div v-else class="mt-4 grid gap-5 sm:grid-cols-[148px_minmax(0,1fr)] sm:items-start">
      <!-- Prévia -->
      <a
        v-if="url"
        :href="url"
        target="_blank"
        rel="noopener"
        class="mx-auto block w-36 overflow-hidden rounded-xl shadow-[0_10px_24px_-12px_rgb(76_29_149/0.45)] ring-1 ring-slate-900/10 transition-transform focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-500/30 motion-safe:hover:-translate-y-0.5 sm:mx-0 sm:w-full"
      >
        <img :src="url" alt="Prévia do comprovante de inscrição" class="block w-full">
        <span class="sr-only">(abre o comprovante em tamanho grande)</span>
      </a>
      <div v-else class="mx-auto aspect-[1080/1560] w-36 rounded-xl bg-slate-100 motion-safe:animate-pulse sm:mx-0 sm:w-full" aria-hidden="true" />

      <ol class="space-y-4">
        <li class="flex gap-2.5">
          <span class="numero" aria-hidden="true">1</span>
          <div class="min-w-0 flex-1">
            <p class="text-[15px] leading-snug text-slate-900">Baixe o comprovante no seu celular ou computador.</p>
            <div class="mt-2.5 flex flex-wrap gap-2">
              <a
                v-if="url"
                :href="url"
                :download="nomeArquivo"
                class="inline-flex h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-violet-600 px-4 text-[15px] text-white shadow-[0_8px_20px_-8px_rgb(124_58_237/0.7)] transition-colors hover:bg-violet-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-500/30"
                @click="baixado = true"
              >
                <i class="fa-solid fa-download text-sm" aria-hidden="true" />
                Baixar comprovante
              </a>
              <button
                v-else
                type="button"
                disabled
                class="inline-flex h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-violet-600/60 px-4 text-[15px] text-white"
              >
                <i class="fa-solid fa-spinner text-sm motion-safe:animate-spin" aria-hidden="true" />
                Gerando comprovante...
              </button>
              <button
                v-if="podeCompartilhar"
                type="button"
                class="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-white px-4 text-[15px] text-slate-800 ring-1 ring-inset ring-slate-900/15 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-500/30"
                @click="compartilhar"
              >
                <i class="fa-solid fa-share-nodes text-sm text-slate-500" aria-hidden="true" />
                Compartilhar
              </button>
            </div>
          </div>
        </li>
        <li v-if="props.linkWhatsapp" class="flex gap-2.5">
          <span class="numero" :class="{ 'numero-vez': baixado }" aria-hidden="true">2</span>
          <div class="min-w-0 flex-1">
            <p class="text-[15px] leading-snug text-slate-900">Envie para a nossa equipe no WhatsApp.</p>
            <p class="mt-1 text-[13px] leading-snug text-slate-600">
              A mensagem já vai pronta: é só anexar a imagem do comprovante (no clipe ou no +) e enviar.
            </p>
            <a
              :href="props.linkWhatsapp"
              target="_blank"
              rel="noopener"
              class="mt-2.5 inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#25D366] px-4 text-[15px] text-white shadow-[0_8px_20px_-8px_rgb(37_211_102/0.7)] transition-colors hover:bg-[#1ebe5b] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/30"
            >
              <i class="fa-brands fa-whatsapp text-lg" aria-hidden="true" />
              Enviar para a equipe
            </a>
          </div>
        </li>
      </ol>
    </div>
  </section>
</template>

<style scoped>
/* Número de cada passo (igual ao Pix direto). */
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
/* Depois de baixar, o passo 2 chama atenção. */
@media (prefers-reduced-motion: no-preference) {
  .numero-vez {
    animation: chamar 1.8s ease-in-out infinite;
  }
}
@keyframes chamar {
  0%, 100% { box-shadow: 0 0 0 0 rgb(124 58 237 / 0.4); }
  50% { box-shadow: 0 0 0 7px rgb(124 58 237 / 0); }
}
</style>
