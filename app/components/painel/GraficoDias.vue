<script setup lang="ts">
import type { CorOnda } from './GraficoOnda.vue'

/**
 * Onda por dia, uma série só (o título diz o que é, sem legenda). Passe o
 * mouse ou toque no gráfico para ver o dia e o número. O maior dia leva o
 * número em cima.
 */
const props = withDefaults(defineProps<{
  titulo: string
  dias: { dia: string, valor: number }[]
  /** [singular, plural], ex.: ['inscrição', 'inscrições'] */
  unidade: [string, string]
  cor?: CorOnda
}>(), { cor: 'violeta' })

function quantos(valor: number) {
  return `${valor} ${valor === 1 ? props.unidade[0] : props.unidade[1]}`
}

const series = computed(() => [{ nome: props.titulo, valores: props.dias.map(d => d.valor), cor: props.cor }])
</script>

<template>
  <figure class="min-w-0">
    <figcaption class="mb-2 text-sm text-muted-foreground">{{ titulo }}</figcaption>
    <PainelGraficoOnda
      :titulo="titulo"
      :dias="dias.map(d => d.dia)"
      :series="series"
      :formatar="quantos"
      inteiro
      :altura="175"
    />
  </figure>
</template>
