<script setup lang="ts">
// Botão do cabeçalho do painel que copia o link do site de inscrição.
// Usa o endereço em que o painel está aberto: serve no teste e no site no ar.
// No celular fica só o ícone e o "Link copiado!" aparece num balão embaixo.
// <PainelCopiarLink caminho="/matricula?curso=..." rotulo="Copiar link da matrícula" />
const props = withDefaults(defineProps<{
  caminho?: string
  rotulo?: string
  /** Texto em telas médias (tablet), onde o rótulo inteiro não cabe. */
  rotuloCurto?: string
}>(), { caminho: '/', rotulo: 'Copiar link de inscrição', rotuloCurto: 'Copiar link' })

const { copiar: copiarTexto } = useCopiar()
const estado = ref<'parado' | 'copiado' | 'erro'>('parado')
let espera: ReturnType<typeof setTimeout> | undefined

async function copiar() {
  const link = new URL(props.caminho, window.location.origin).toString()
  estado.value = (await copiarTexto(link)) ? 'copiado' : 'erro'
  clearTimeout(espera)
  espera = setTimeout(() => { estado.value = 'parado' }, 2500)
}
onBeforeUnmount(() => clearTimeout(espera))

const aparencia = computed(() => ({
  parado: {
    icone: 'fa-regular fa-copy',
    texto: props.rotulo,
    curto: props.rotuloCurto,
    cor: 'bg-gradient-to-r from-violet-600 to-fuchsia-600 shadow-[0_8px_20px_-10px_rgb(124_58_237/0.9)] hover:brightness-110'
  },
  copiado: {
    icone: 'fa-solid fa-check',
    texto: 'Link copiado!',
    curto: 'Link copiado!',
    cor: 'bg-emerald-600 shadow-[0_8px_20px_-10px_rgb(5_150_105/0.9)]'
  },
  erro: {
    icone: 'fa-solid fa-triangle-exclamation',
    texto: 'Não deu para copiar',
    curto: 'Não copiou',
    cor: 'bg-red-600'
  }
}[estado.value]))
</script>

<template>
  <div class="relative">
    <button
      type="button"
      class="inline-flex h-9 w-9 items-center justify-center gap-2 rounded-lg text-sm font-normal text-white transition-[background-color,filter,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-auto sm:px-3.5"
      :class="aparencia.cor"
      :aria-label="aparencia.texto"
      :title="aparencia.texto"
      @click="copiar"
    >
      <i class="text-[13px]" :class="aparencia.icone" aria-hidden="true" />
      <!-- Os dois textos ocupam o mesmo lugar: trocar não mexe na largura do botão. -->
      <span class="hidden justify-items-start sm:grid lg:hidden" aria-hidden="true">
        <span class="col-start-1 row-start-1" :class="{ invisible: estado !== 'parado' }">{{ rotuloCurto }}</span>
        <span class="col-start-1 row-start-1" :class="{ invisible: estado === 'parado' }">{{ aparencia.curto }}</span>
      </span>
      <span class="hidden justify-items-start lg:grid" aria-hidden="true">
        <span class="col-start-1 row-start-1" :class="{ invisible: estado !== 'parado' }">{{ rotulo }}</span>
        <span class="col-start-1 row-start-1" :class="{ invisible: estado === 'parado' }">{{ aparencia.texto }}</span>
      </span>
    </button>

    <!-- Celular: balão com o aviso -->
    <Transition name="balao">
      <span
        v-if="estado !== 'parado'"
        class="absolute right-0 top-full z-10 mt-2 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs text-white shadow-lg sm:hidden"
        :class="estado === 'copiado' ? 'bg-emerald-600' : 'bg-red-600'"
        aria-hidden="true"
      >
        {{ aparencia.texto }}
      </span>
    </Transition>

    <span class="sr-only" aria-live="polite">{{ estado === 'copiado' ? 'Link copiado' : estado === 'erro' ? 'Não foi possível copiar o link' : '' }}</span>
  </div>
</template>

<style scoped>
.balao-enter-active,
.balao-leave-active {
  transition: opacity 0.15s ease, transform 0.15s ease;
}
.balao-enter-from,
.balao-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
@media (prefers-reduced-motion: reduce) {
  .balao-enter-active,
  .balao-leave-active {
    transition: none;
  }
}
</style>
