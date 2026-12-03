<script setup lang="ts">
// Botão de copiar (<InscricaoBotaoCopiar :texto rotulo depois @copiado />):
// código do Pix ou chave Pix. Ao copiar, fica verde e escrito "Copiado!"; a
// frase de `depois` (o que fazer em seguida) fica na tela.
const props = withDefaults(defineProps<{
  /** O que vai para a área de transferência. */
  texto: string
  rotulo?: string
  /** Próximo passo, mostrado depois da primeira cópia. */
  depois?: string
}>(), {
  rotulo: 'Copiar código Pix',
  depois: ''
})
const emit = defineEmits<{ copiado: [] }>()

const { copiar } = useCopiar()
const copiado = ref(false)
const jaCopiou = ref(false)
const falhou = ref(false)
let espera: ReturnType<typeof setTimeout> | undefined

async function aoTocar() {
  const ok = await copiar(props.texto)
  falhou.value = !ok
  if (!ok) return
  copiado.value = true
  jaCopiou.value = true
  emit('copiado')
  clearTimeout(espera)
  espera = setTimeout(() => { copiado.value = false }, 3000)
}
onBeforeUnmount(() => clearTimeout(espera))
</script>

<template>
  <div>
    <button
      type="button"
      class="botao-site botao-escuro h-12 w-full rounded-xl px-4 text-base"
      :class="{ '!bg-emerald-600': copiado }"
      @click="aoTocar"
    >
      <i :class="copiado ? 'fa-solid fa-check' : 'fa-regular fa-copy'" class="text-sm" aria-hidden="true" />
      {{ copiado ? 'Copiado!' : props.rotulo }}
    </button>
    <p class="sr-only" aria-live="polite">{{ copiado ? 'Copiado' : '' }}</p>
    <p v-if="falhou" class="mt-2 flex items-start gap-1.5 text-sm leading-snug text-red-700" role="alert">
      <i class="fa-solid fa-circle-exclamation mt-[3px] shrink-0 text-[13px]" aria-hidden="true" />
      <span>Não deu para copiar. Toque e segure no texto do quadro para copiar.</span>
    </p>
    <p v-else-if="jaCopiou && props.depois" class="mt-2 flex items-start gap-1.5 text-sm leading-snug text-emerald-800">
      <i class="fa-solid fa-circle-check mt-[3px] shrink-0 text-[13px] text-emerald-600" aria-hidden="true" />
      <span>{{ props.depois }}</span>
    </p>
  </div>
</template>
