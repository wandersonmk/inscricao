<script setup lang="ts">
// Ícone do tipo de campo (<PainelFormulariosIconeTipo tipo="escolha" />).
// O do WhatsApp é da família "brands"; os outros, "solid".
const props = defineProps<{ tipo: TipoCampo }>()
const classe = computed(() => {
  const icone = TIPOS_CAMPO[props.tipo]?.icone ?? 'fa-question'
  return icone.includes('fa-brands') ? icone : `fa-solid ${icone}`
})
</script>

<template>
  <i :class="classe" aria-hidden="true" />
</template>
