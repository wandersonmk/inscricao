<script setup lang="ts">
import type { AssistentePublico } from '#shared/types/assistente'

/**
 * Botão "Tire suas dúvidas" do site público e a janela de conversa com o
 * assistente (Claude). Só aparece quando o assistente está ligado no painel
 * (Assistente) e o Claude está conectado (Configurações).
 * Antes da primeira pergunta pede nome e WhatsApp (vira um lead no painel).
 * Computador: janela no canto, que pode ser ampliada (fica lembrado).
 * Celular: tela cheia.
 */
const CHAVE_AMPLIADO = 'academy-assistente-ampliado'
const visivel = useState('assistente-visivel', () => false)
const aberto = useState('assistente-aberto', () => false)
const config = ref<AssistentePublico | null>(null)
/** Monta a conversa só na primeira vez que abre (e mantém depois). */
const montado = ref(false)
const botao = ref<HTMLButtonElement | null>(null)
const conversa = ref<{ recomecar: () => void, focar: () => void } | null>(null)
const rota = useRoute()
/** Computador: janela maior, para ler os cartões e as respostas com folga. */
const ampliado = ref(false)

function alternarTamanho() {
  ampliado.value = !ampliado.value
  try {
    localStorage.setItem(CHAVE_AMPLIADO, ampliado.value ? '1' : '0')
  } catch { /* navegador sem armazenamento */ }
}

// Botão "Matricular-se" de um cartão leva para outra página: a janela fecha
// (no celular ela cobre a tela toda).
watch(() => rota.fullPath, () => {
  if (aberto.value) {
    aberto.value = false
    travarRolagem(false)
  }
})

onMounted(async () => {
  try {
    ampliado.value = localStorage.getItem(CHAVE_AMPLIADO) === '1'
  } catch { /* navegador sem armazenamento */ }
  try {
    const c = await $fetch<AssistentePublico>('/api/assistente/config')
    if (c?.ativo) {
      config.value = c
      visivel.value = true
    }
  } catch { /* sem assistente */ }
  window.addEventListener('keydown', aoTeclar)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', aoTeclar)
  visivel.value = false
  aberto.value = false
  travarRolagem(false)
})

function ehCelular() {
  return window.matchMedia('(max-width: 639px)').matches
}
/** No celular a janela ocupa a tela: a página de trás não rola. */
function travarRolagem(travar: boolean) {
  if (!import.meta.client) return
  document.documentElement.style.overflow = travar && ehCelular() ? 'hidden' : ''
}

function abrir() {
  montado.value = true
  aberto.value = true
  travarRolagem(true)
  nextTick(() => setTimeout(() => conversa.value?.focar(), 60))
}
function fechar() {
  aberto.value = false
  travarRolagem(false)
  nextTick(() => botao.value?.focus())
}
function aoTeclar(e: KeyboardEvent) {
  if (e.key === 'Escape' && aberto.value) fechar()
}
</script>

<template>
  <template v-if="config">
    <!-- Botão flutuante -->
    <Transition
      enter-active-class="transition duration-300 ease-out motion-reduce:transition-none"
      enter-from-class="translate-y-4 opacity-0"
      leave-active-class="transition duration-150 ease-in motion-reduce:transition-none"
      leave-to-class="translate-y-4 opacity-0"
    >
      <button
        v-if="!aberto"
        ref="botao"
        type="button"
        class="group fixed bottom-5 right-5 z-50 flex h-14 items-center gap-2.5 rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-600 pl-4 pr-4 text-white shadow-[0_12px_32px_-10px_rgb(109_40_217/0.65)] transition-[transform,box-shadow] duration-200 hover:shadow-[0_16px_36px_-10px_rgb(109_40_217/0.75)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-500/35 motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-[0.97] sm:bottom-6 sm:right-6 sm:pr-5"
        aria-haspopup="dialog"
        :aria-expanded="aberto"
        aria-controls="janela-assistente"
        @click="abrir"
      >
        <span class="relative flex h-6 w-6 items-center justify-center">
          <i class="fa-solid fa-comments text-lg" aria-hidden="true" />
          <span class="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-violet-600" aria-hidden="true" />
        </span>
        <span class="hidden text-[15px] font-normal sm:inline">Tire suas dúvidas</span>
        <span class="sr-only sm:hidden">Tire suas dúvidas com o {{ config.nome }}</span>
      </button>
    </Transition>

    <!-- Fundo escuro (celular) -->
    <Transition
      enter-active-class="transition-opacity duration-200 motion-reduce:transition-none"
      enter-from-class="opacity-0"
      leave-active-class="transition-opacity duration-150 motion-reduce:transition-none"
      leave-to-class="opacity-0"
    >
      <div v-if="aberto" class="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[2px] sm:hidden" aria-hidden="true" @click="fechar" />
    </Transition>

    <!-- Janela da conversa -->
    <Transition
      enter-active-class="transition duration-200 ease-out motion-reduce:transition-none"
      enter-from-class="translate-y-6 opacity-0 sm:translate-y-3 sm:scale-[0.98]"
      leave-active-class="transition duration-150 ease-in motion-reduce:transition-none"
      leave-to-class="translate-y-6 opacity-0 sm:translate-y-3 sm:scale-[0.98]"
    >
      <section
        v-if="montado"
        v-show="aberto"
        id="janela-assistente"
        role="dialog"
        aria-modal="false"
        aria-labelledby="titulo-assistente"
        class="janela-assistente fixed inset-x-0 bottom-0 top-[max(env(safe-area-inset-top),0.75rem)] z-[60] flex origin-bottom-right flex-col overflow-hidden rounded-t-2xl bg-card shadow-2xl ring-1 ring-slate-900/10 sm:inset-auto sm:bottom-6 sm:right-6 sm:top-auto sm:rounded-2xl"
        :class="ampliado
          ? 'sm:h-[min(880px,calc(100dvh-3rem))] sm:w-[min(780px,calc(100vw-3rem))]'
          : 'sm:h-[min(620px,calc(100dvh-3rem))] sm:w-[390px]'"
      >
        <!-- Cabeçalho -->
        <header class="flex shrink-0 items-center gap-3 border-b border-border bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-3 text-white">
          <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-inset ring-white/25" aria-hidden="true">
            <i class="fa-solid fa-graduation-cap text-sm" />
          </span>
          <div class="min-w-0 flex-1">
            <h2 id="titulo-assistente" class="truncate text-[15px] font-semibold leading-5">{{ config.nome }}</h2>
            <p class="flex items-center gap-1.5 text-xs text-white/80">
              <span class="h-1.5 w-1.5 rounded-full bg-emerald-300" aria-hidden="true" />
              Responde na hora, a qualquer momento
            </p>
          </div>
          <button
            type="button"
            class="flex h-9 w-9 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            aria-label="Começar uma nova conversa"
            title="Nova conversa"
            @click="conversa?.recomecar()"
          >
            <i class="fa-solid fa-rotate-right text-sm" aria-hidden="true" />
          </button>
          <button
            type="button"
            class="hidden h-9 w-9 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 sm:flex"
            :aria-label="ampliado ? 'Diminuir a janela da conversa' : 'Ampliar a janela da conversa'"
            :title="ampliado ? 'Diminuir' : 'Ampliar'"
            @click="alternarTamanho"
          >
            <i
              class="fa-solid text-sm"
              :class="ampliado ? 'fa-down-left-and-up-right-to-center' : 'fa-up-right-and-down-left-from-center'"
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            class="flex h-9 w-9 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            aria-label="Fechar a conversa"
            title="Fechar"
            @click="fechar"
          >
            <i class="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </header>

        <AssistenteConversa
          ref="conversa"
          class="min-h-0 flex-1"
          :nome="config.nome"
          :saudacao="config.saudacao"
          :sugestoes="config.sugestoes"
          guardar
          pedir-contato
        />
      </section>
    </Transition>
  </template>
</template>

<style scoped>
/* Computador: ampliar e diminuir animam o tamanho (junto com a entrada da janela). */
@media (min-width: 640px) and (prefers-reduced-motion: no-preference) {
  .janela-assistente {
    transition-property: width, height, transform, opacity;
    transition-duration: 0.22s;
    transition-timing-function: cubic-bezier(0.2, 0.8, 0.2, 1);
  }
}
</style>
