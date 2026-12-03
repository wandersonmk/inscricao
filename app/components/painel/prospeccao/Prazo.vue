<script setup lang="ts">
// Prazo do follow-up (<PainelProspeccaoPrazo :retorno :so-mes />): pílula
// vermelha, amarela ou verde pela proximidade da data, sempre com ícone e
// texto ("Ligar hoje", "Em 5 dias", "Atrasado 2 dias"); a cor nunca é a
// única pista. Com `data`, mostra também quando ("janeiro/2027").
const props = withDefaults(defineProps<{
  retorno: string | null
  soMes?: boolean
  data?: boolean
}>(), { soMes: false, data: false })

const prazo = computed(() => prazoDoRetorno(props.retorno, props.soMes))
const quando = computed(() => textoDoRetorno(props.retorno, props.soMes))
</script>

<template>
  <span v-if="prazo" class="inline-flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
    <span
      class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px]"
      :class="FAIXA_RETORNO_INFO[prazo.faixa].classe"
      :title="`${FAIXA_RETORNO_INFO[prazo.faixa].rotulo}: retorno ${soMes ? 'em' : 'no dia'} ${quando}`"
    >
      <i class="fa-solid text-[10px]" :class="prazo.icone" aria-hidden="true" />
      {{ prazo.texto }}
    </span>
    <span v-if="data" class="whitespace-nowrap text-xs text-muted-foreground">{{ quando }}</span>
  </span>
</template>
