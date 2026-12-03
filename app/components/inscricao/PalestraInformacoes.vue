<script setup lang="ts">
// Tudo sobre a palestra, por cima da página (<InscricaoPalestraInformacoes
// v-model :palestra />), aberto pelo "Ver informações" do cartão do início:
// descrição inteira, dia e horário, local com o mapa, palestrantes com o
// "quem é", vagas e valor, e o botão "Inscrever-se". No celular sobe de baixo
// (folha); no computador fica no meio. Fecha no Esc, no X e no clique fora.
const aberto = defineModel<boolean>({ default: false })
const props = defineProps<{
  palestra: PalestraVitrine
}>()

const idTitulo = useId()
const caixa = ref<HTMLElement | null>(null)
const botaoFechar = ref<HTMLButtonElement | null>(null)
let focoAntes: HTMLElement | null = null

const encerrada = computed(() => props.palestra.situacao === 'encerrada')
/** Sem inscrição: vagas esgotadas ou inscrições encerradas. */
const lotada = computed(() => encerrada.value || props.palestra.situacao === 'lotada')
const gratuita = computed(() => props.palestra.valor === null)

function fechar() {
  aberto.value = false
}

/** Esc fecha; Tab fica dentro do card. */
function aoTeclar(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    fechar()
    return
  }
  if (e.key !== 'Tab' || !caixa.value) return
  const focaveis = [...caixa.value.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')]
  if (!focaveis.length) return
  const primeiro = focaveis[0]!
  const ultimo = focaveis[focaveis.length - 1]!
  if (e.shiftKey && document.activeElement === primeiro) {
    e.preventDefault()
    ultimo.focus()
  } else if (!e.shiftKey && document.activeElement === ultimo) {
    e.preventDefault()
    primeiro.focus()
  }
}

watch(aberto, (agora) => {
  if (!import.meta.client) return
  if (agora) {
    focoAntes = document.activeElement as HTMLElement | null
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', aoTeclar)
    void nextTick(() => botaoFechar.value?.focus())
  } else {
    document.body.style.overflow = ''
    window.removeEventListener('keydown', aoTeclar)
    focoAntes?.focus()
  }
})
onBeforeUnmount(() => {
  if (!import.meta.client) return
  window.removeEventListener('keydown', aoTeclar)
  if (aberto.value) document.body.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <Transition name="info">
      <div
        v-if="aberto"
        class="fonte-site fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 font-marca text-slate-900 antialiased backdrop-blur-sm sm:items-center sm:p-4"
        @click.self="fechar"
      >
        <div
          ref="caixa"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="idTitulo"
          class="caixa flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-[0_24px_64px_-12px_rgb(2_44_34/0.45)] sm:max-h-[calc(100dvh-2rem)] sm:rounded-3xl"
          style="--cor-fundo: #ecfdf5; --cor-forte: #047857; --cor-suave: rgb(16 185 129 / 0.35)"
        >
          <!-- Topo verde: selos, título e fechar -->
          <div class="relative shrink-0 bg-gradient-to-br from-emerald-100 via-emerald-50 to-teal-50 px-5 pb-5 pt-5 sm:px-7">
            <span class="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-400" aria-hidden="true" />
            <div class="flex items-start justify-between gap-3">
              <div class="flex flex-wrap items-center gap-1.5 pt-1">
                <span class="inline-flex items-center gap-1.5 rounded-md bg-white/85 px-2.5 py-1 text-xs font-medium leading-none text-emerald-800 ring-1 ring-inset ring-emerald-600/25">
                  <i class="fa-solid fa-microphone-lines text-[10px]" aria-hidden="true" />
                  Palestra
                </span>
                <AppSelo v-if="gratuita" tom="sucesso" icone="fa-solid fa-gift">Gratuita</AppSelo>
                <AppSelo v-if="lotada" tom="perigo" icone="fa-solid fa-lock">{{ encerrada ? 'Inscrições encerradas' : 'Esgotada' }}</AppSelo>
              </div>
              <button
                ref="botaoFechar"
                type="button"
                class="-mr-1.5 -mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-white/80 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                aria-label="Fechar"
                @click="fechar"
              >
                <i class="fa-solid fa-xmark text-[18px]" aria-hidden="true" />
              </button>
            </div>
            <h2 :id="idTitulo" class="mt-3 text-[22px] font-medium leading-tight tracking-[-0.02em] text-slate-950 sm:text-[26px]">{{ props.palestra.titulo }}</h2>
          </div>

          <!-- Só o meio rola -->
          <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-7">
            <p v-if="props.palestra.descricao" class="whitespace-pre-line text-[15px] leading-relaxed text-slate-600 sm:text-base">{{ props.palestra.descricao }}</p>

            <PalestraInfo :palestra="props.palestra" class="mt-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" />

            <div class="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-emerald-50 px-4 py-3 ring-1 ring-inset ring-emerald-600/15">
              <span class="text-sm text-slate-600">{{ gratuita ? 'Inscrição' : 'Valor da inscrição' }}</span>
              <span class="text-right">
                <span class="block text-lg font-medium leading-tight tabular-nums text-emerald-800">{{ gratuita ? 'Gratuita' : formatarMoeda(props.palestra.valor!) }}</span>
                <span v-if="!gratuita" class="block text-xs text-slate-500">Pix ou cartão</span>
              </span>
            </div>
          </div>

          <!-- Rodapé fixo: inscrever-se -->
          <div class="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-900/[0.06] px-5 py-4 sm:flex-row sm:items-center sm:justify-end sm:px-7">
            <button
              type="button"
              class="inline-flex h-11 items-center justify-center rounded-full px-5 text-[15px] text-slate-700 ring-1 ring-inset ring-slate-900/10 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              @click="fechar"
            >
              Fechar
            </button>
            <NuxtLink
              v-if="!lotada"
              :to="`/p/${props.palestra.codigo}`"
              class="botao-palestra group h-12 px-7 text-base"
            >
              Inscrever-se
              <i class="fa-solid fa-arrow-right text-sm transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </NuxtLink>
            <p v-else class="text-center text-sm text-slate-500 sm:text-right">{{ encerrada ? 'As inscrições desta palestra estão encerradas.' : 'As vagas desta palestra acabaram.' }}</p>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* Inter com as letras alternativas do site (o card vai para o <body>). */
.fonte-site {
  font-feature-settings: 'cv02', 'cv03', 'cv04', 'cv11';
}
.info-enter-active,
.info-leave-active {
  transition: opacity 0.2s ease;
}
.info-enter-active .caixa,
.info-leave-active .caixa {
  transition: transform 0.25s cubic-bezier(0.2, 0.7, 0.3, 1);
}
.info-enter-from,
.info-leave-to {
  opacity: 0;
}
.info-enter-from .caixa,
.info-leave-to .caixa {
  transform: translateY(24px);
}
@media (prefers-reduced-motion: reduce) {
  .info-enter-active .caixa,
  .info-leave-active .caixa {
    transition: none;
  }
}
</style>
