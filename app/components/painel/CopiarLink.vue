<script setup lang="ts">
// Copia o link do site de inscrição (<PainelCopiarLink />).
// Usa o endereço em que o painel está aberto: serve no teste e no site no ar.
// <PainelCopiarLink caminho="/matricula?curso=..." rotulo="Copiar link da matrícula" />
const props = withDefaults(defineProps<{
  caminho?: string
  rotulo?: string
}>(), { caminho: '/', rotulo: 'Copiar link de inscrição' })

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
  parado: { icone: 'fa-regular fa-copy', texto: props.rotulo, cor: 'text-muted-foreground hover:bg-muted hover:text-foreground' },
  copiado: { icone: 'fa-solid fa-check', texto: 'Link copiado!', cor: 'text-green-700 dark:text-green-300' },
  erro: { icone: 'fa-solid fa-triangle-exclamation', texto: 'Não deu para copiar', cor: 'text-red-600 dark:text-red-300' }
}[estado.value]))
</script>

<template>
  <div>
    <button
      type="button"
      class="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm transition-colors"
      :class="aparencia.cor"
      @click="copiar"
    >
      <i class="w-4 text-center text-[13px]" :class="aparencia.icone" aria-hidden="true" />
      {{ aparencia.texto }}
    </button>
    <span class="sr-only" aria-live="polite">{{ estado === 'copiado' ? 'Link copiado' : estado === 'erro' ? 'Não foi possível copiar o link' : '' }}</span>
  </div>
</template>
