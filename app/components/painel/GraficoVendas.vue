<script setup lang="ts">
/**
 * Vendas por dia em R$, duas ondas na mesma escala: vendido (pagamento
 * confirmado, no dia da confirmação) e a receber (aguardando pagamento, no
 * dia da inscrição). Passe o mouse ou toque no gráfico para ver o dia, os
 * dois valores e a soma.
 */
type DiaVenda = { dia: string, confirmado: number, aguardando: number }

const props = defineProps<{
  dias: DiaVenda[]
}>()

const reaisCurtos = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1 })
const eixo = (v: number) => reaisCurtos.format(v)

const series = computed(() => [
  { nome: 'Vendido', valores: props.dias.map(d => d.confirmado), cor: 'violeta' as const },
  { nome: 'A receber', valores: props.dias.map(d => d.aguardando), cor: 'ambar' as const }
])
</script>

<template>
  <PainelGraficoOnda
    titulo="Vendas por dia"
    :dias="dias.map(d => d.dia)"
    :series="series"
    :formatar="formatarMoeda"
    :formatar-eixo="eixo"
    total
    :altura="190"
    vazio="Nenhuma venda nestes dias."
  />
</template>
