<script setup lang="ts">
// Liga/desliga com cara de chave (<PainelChaveSituacao :ligado rotulo-ligado
// rotulo-desligado @trocar />): a chavinha à esquerda e o estado escrito ao
// lado. Usado nos cartões de curso e de palestra (matrículas e site).
const props = withDefaults(defineProps<{
  ligado: boolean
  rotuloLigado: string
  rotuloDesligado: string
  /** Nome para o leitor de tela (ex.: "Matrículas abertas em Curso X"). */
  nome: string
  carregando?: boolean
  desabilitado?: boolean
  /** Cor quando ligado. */
  tom?: 'verde' | 'violeta'
  dica?: string
}>(), { carregando: false, desabilitado: false, tom: 'verde', dica: undefined })
const emit = defineEmits<{ trocar: [] }>()
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="props.ligado"
    :aria-label="props.nome"
    :title="props.dica"
    :disabled="props.desabilitado || props.carregando"
    class="interruptor"
    :class="[props.ligado ? `ligado ${props.tom}` : 'desligado']"
    @click.stop="emit('trocar')"
  >
    <span class="trilho" aria-hidden="true"><span class="bolinha" /></span>
    <span class="whitespace-nowrap">{{ props.ligado ? props.rotuloLigado : props.rotuloDesligado }}</span>
    <i v-if="props.carregando" class="fa-solid fa-spinner text-[10px] motion-safe:animate-spin" aria-hidden="true" />
  </button>
</template>

<style scoped>
.interruptor {
  display: inline-flex;
  min-height: 2rem;
  cursor: pointer;
  align-items: center;
  gap: 0.5rem;
  border-radius: 0.5rem;
  padding: 0.125rem 0.375rem 0.125rem 0.125rem;
  font-size: 0.75rem;
  transition: background-color 0.15s ease;
}
.interruptor:hover:not(:disabled) {
  background-color: rgb(139 92 246 / 0.1);
}
.interruptor:focus-visible {
  outline: 2px solid rgb(139 92 246 / 0.6);
  outline-offset: 1px;
}
.interruptor:disabled {
  cursor: default;
  opacity: 0.6;
}
.trilho {
  position: relative;
  height: 1.125rem;
  width: 2rem;
  flex-shrink: 0;
  border-radius: 9999px;
  background-color: rgb(148 163 184 / 0.7);
  transition: background-color 0.15s ease;
}
.bolinha {
  position: absolute;
  left: 0.125rem;
  top: 0.125rem;
  height: 0.875rem;
  width: 0.875rem;
  border-radius: 9999px;
  background-color: #fff;
  box-shadow: 0 1px 2px rgb(15 23 42 / 0.3);
  transition: transform 0.15s ease;
}
.ligado .bolinha {
  transform: translateX(0.875rem);
}
.ligado.verde .trilho {
  background-color: #16a34a;
}
.ligado.violeta .trilho {
  background-color: #7c3aed;
}
.desligado {
  color: hsl(var(--muted-foreground));
}
@media (prefers-reduced-motion: reduce) {
  .trilho,
  .bolinha {
    transition: none;
  }
}
</style>
