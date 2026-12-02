<script setup lang="ts">
// Tela depois de enviar (<FormularioSucesso :aparencia :titulo />): selo de
// confirmação animado, título e texto da aparência, botão do WhatsApp (se
// houver) e, se configurado, leva a pessoa para outro endereço depois de
// alguns segundos (dá para ficar). Na prévia do painel não redireciona.
const props = withDefaults(defineProps<{
  aparencia: AparenciaFormulario
  /** Título do formulário (vai na mensagem do WhatsApp). */
  titulo: string
  previa?: boolean
  tagTitulo?: 'h1' | 'h2'
}>(), { previa: false, tagTitulo: 'h1' })

const SEGUNDOS = 8
const restante = ref(SEGUNDOS)
const indo = ref(false)
let relogio: ReturnType<typeof setInterval> | undefined

const tituloSucesso = computed(() => props.aparencia.sucessoTitulo || APARENCIA_PADRAO.sucessoTitulo)
const textoSucesso = computed(() => props.aparencia.sucessoTexto || APARENCIA_PADRAO.sucessoTexto)
const linkConversa = computed(() => (props.aparencia.whatsapp
  ? linkWhatsApp(props.aparencia.whatsapp, `Olá! Acabei de responder o formulário "${props.titulo}".`)
  : ''))
const destino = computed(() => props.aparencia.redirecionar || '')
const dominio = computed(() => {
  try { return new URL(destino.value).hostname.replace(/^www\./, '') } catch { return destino.value }
})

const cabecalho = ref<HTMLElement | null>(null)

function parar() {
  clearInterval(relogio)
  relogio = undefined
}

onMounted(() => {
  if (props.previa) return
  // Leitor de tela e teclado começam pela confirmação.
  cabecalho.value?.focus({ preventScroll: true })
  if (!destino.value) return
  indo.value = true
  relogio = setInterval(() => {
    restante.value -= 1
    if (restante.value <= 0) {
      parar()
      window.location.href = destino.value
    }
  }, 1000)
})
onBeforeUnmount(parar)

function ficar() {
  parar()
  indo.value = false
}
</script>

<template>
  <div class="py-4 text-center text-slate-900">
    <!-- Selo: o círculo surge, o anel se espalha e o "certo" aparece -->
    <span class="selo relative mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[color:var(--cor-forte)] bg-[image:var(--degrade)] text-white" aria-hidden="true">
      <span class="anel absolute inset-0 rounded-full border-2 border-[color:var(--cor)]" />
      <i class="certo fa-solid fa-check text-[34px]" />
    </span>
    <component
      :is="tagTitulo"
      ref="cabecalho"
      tabindex="-1"
      class="surgir mt-8 text-[26px] font-semibold leading-tight tracking-tight text-slate-950 focus:outline-none sm:text-[32px]"
      style="--atraso: 0.25s"
    >
      {{ tituloSucesso }}
    </component>
    <p class="surgir mx-auto mt-3 max-w-md whitespace-pre-line text-[17px] leading-relaxed text-slate-600 sm:text-[18px]" style="--atraso: 0.35s">{{ textoSucesso }}</p>

    <div class="surgir mx-auto mt-8 grid max-w-sm gap-3" style="--atraso: 0.45s">
      <a
        v-if="linkConversa"
        :href="linkConversa"
        target="_blank"
        rel="noopener"
        class="flex h-14 items-center justify-center gap-2.5 rounded-2xl bg-green-700 px-6 text-lg text-white shadow-[0_10px_24px_-12px_rgb(21_128_61/0.8)] transition-colors hover:bg-green-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-green-600/30"
      >
        <i class="fa-brands fa-whatsapp text-2xl" aria-hidden="true" />
        Falar no WhatsApp
      </a>

      <template v-if="destino">
        <a
          :href="destino"
          class="flex h-14 items-center justify-center gap-2.5 rounded-2xl px-6 text-lg transition-[filter,background-color] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[color:var(--cor-suave)]"
          :class="linkConversa ? 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-50' : 'bg-[color:var(--cor-forte)] bg-[image:var(--degrade)] text-white hover:brightness-110'"
          @click="parar"
        >
          Continuar
          <i class="fa-solid fa-arrow-right text-base" aria-hidden="true" />
        </a>
        <p v-if="indo" class="text-[15px] text-slate-600" aria-live="polite">
          Vamos abrir <span class="text-slate-900">{{ dominio }}</span> em {{ restante }} {{ restante === 1 ? 'segundo' : 'segundos' }}.
          <button type="button" class="ml-1 rounded underline underline-offset-2 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--cor-suave)]" @click="ficar">
            Ficar nesta página
          </button>
        </p>
        <p v-else-if="previa" class="text-sm text-slate-500">Depois de enviar, a pessoa é levada para {{ dominio }}.</p>
      </template>
    </div>
  </div>
</template>

<style scoped>
.selo {
  box-shadow: 0 0 0 10px var(--cor-fundo), 0 18px 40px -14px var(--cor);
}
.anel {
  opacity: 0;
}

/* Animação só para quem não pediu "reduzir movimento". */
@media (prefers-reduced-motion: no-preference) {
  .selo {
    animation: aparecer 0.55s cubic-bezier(0.34, 1.56, 0.64, 1) both;
  }
  .anel {
    animation: espalhar 1s 0.25s ease-out both;
  }
  .certo {
    animation: marcar 0.45s 0.22s cubic-bezier(0.34, 1.56, 0.64, 1) both;
  }
  .surgir {
    animation: subir 0.5s var(--atraso, 0s) cubic-bezier(0.22, 1, 0.36, 1) both;
  }
}

@keyframes aparecer {
  from {
    opacity: 0;
    transform: scale(0.5);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
@keyframes espalhar {
  from {
    opacity: 0.7;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(1.9);
  }
}
@keyframes marcar {
  from {
    opacity: 0;
    transform: scale(0.3) rotate(-25deg);
  }
  to {
    opacity: 1;
    transform: scale(1) rotate(0);
  }
}
@keyframes subir {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
