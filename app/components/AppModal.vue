<script setup lang="ts">
// Modal da casa (no lugar do confirm()/alert() do navegador): fundo escuro
// com desfoque, card arredondado, fecha no Esc e no clique fora.
const aberto = defineModel<boolean>({ default: false })

const props = withDefaults(defineProps<{
  titulo?: string
  /** xl: formulários longos (seções em duas colunas); 2xl: formulários com abas; 3xl: editor com prévia ao lado. */
  largura?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl'
  /** Altura fixa (quase a tela toda): não cresce nem encolhe com o conteúdo, que rola por dentro. */
  alturaFixa?: boolean
  /** Impede fechar (ex.: enquanto salva). */
  travado?: boolean
}>(), {
  titulo: undefined,
  largura: 'md',
  alturaFixa: false,
  travado: false
})

const idTitulo = useId()

const classeLargura = computed(() => ({
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-2xl',
  xl: 'max-w-5xl',
  '2xl': 'max-w-6xl',
  '3xl': 'max-w-[92rem]'
}[props.largura]))

function fechar() {
  if (!props.travado) aberto.value = false
}

function aoTeclar(evento: KeyboardEvent) {
  if (evento.key === 'Escape') fechar()
}

let ligado = false
function ligarEventos(ligar: boolean) {
  if (!import.meta.client || ligar === ligado) return
  ligado = ligar
  if (ligar) window.addEventListener('keydown', aoTeclar)
  else window.removeEventListener('keydown', aoTeclar)
  // Trava a rolagem da página atrás do modal.
  document.body.style.overflow = ligar ? 'hidden' : ''
}

watch(aberto, ligarEventos, { immediate: true })
onBeforeUnmount(() => ligarEventos(false))
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div
        v-if="aberto"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        @click.self="fechar"
      >
        <div
          role="dialog"
          aria-modal="true"
          :aria-labelledby="props.titulo ? idTitulo : undefined"
          class="cartao flex max-h-[calc(100dvh-2rem)] w-full flex-col rounded-2xl border border-border bg-card text-card-foreground shadow-2xl"
          :class="[classeLargura, { 'h-[min(calc(100dvh_-_2rem),60rem)]': props.alturaFixa }]"
        >
          <!-- Título e botões ficam fixos; só o conteúdo rola (nunca passa da tela). -->
          <div v-if="props.titulo" class="flex shrink-0 items-center justify-between gap-4 border-b border-border px-5 py-4">
            <h2 :id="idTitulo" class="text-base font-semibold">{{ props.titulo }}</h2>
            <button
              type="button"
              class="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
              aria-label="Fechar"
              :disabled="props.travado"
              @click="fechar"
            >
              <i class="fa-solid fa-xmark" aria-hidden="true" />
            </button>
          </div>

          <!-- Abas (opcional): fixas abaixo do título, fora da rolagem. -->
          <div v-if="$slots.abas" class="shrink-0 border-b border-border px-5">
            <slot name="abas" />
          </div>

          <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
            <slot />
          </div>

          <div v-if="$slots.rodape" class="flex shrink-0 flex-wrap justify-end gap-2 border-t border-border px-5 py-4">
            <slot name="rodape" />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.18s ease;
}
.modal-enter-active .cartao,
.modal-leave-active .cartao {
  transition: transform 0.18s ease;
}
.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}
.modal-enter-from .cartao,
.modal-leave-to .cartao {
  transform: scale(0.96);
}
</style>
