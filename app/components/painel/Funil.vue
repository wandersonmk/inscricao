<script setup lang="ts">
/**
 * Funil da visita: quantos abriram o link, começaram a preencher e enviaram.
 * Entre uma etapa e outra mostra quantos pararam ali.
 */
const props = defineProps<{
  etapas: { rotulo: string, valor: number, icone: string }[]
}>()

const maior = computed(() => Math.max(1, ...props.etapas.map(e => e.valor)))

function largura(valor: number) {
  return `${Math.max(valor > 0 ? 3 : 0, (valor / maior.value) * 100)}%`
}

function pararam(i: number) {
  const antes = props.etapas[i - 1]?.valor ?? 0
  const agora = props.etapas[i]?.valor ?? 0
  const n = Math.max(0, antes - agora)
  return { n, pct: antes > 0 ? Math.round((n / antes) * 100) : 0 }
}
</script>

<template>
  <ol class="space-y-1">
    <li v-for="(etapa, i) in etapas" :key="etapa.rotulo">
      <p v-if="i > 0 && pararam(i).n > 0" class="flex items-center gap-2 py-1.5 pl-2.5 text-xs text-muted-foreground">
        <i class="fa-solid fa-arrow-turn-down text-[10px]" aria-hidden="true" />
        <span><span class="tabular-nums text-foreground">{{ pararam(i).n }}</span> pararam aqui ({{ pararam(i).pct }}%)</span>
      </p>
      <div class="flex items-center justify-between gap-3 text-sm">
        <span class="flex min-w-0 items-center gap-2.5 text-muted-foreground">
          <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-violet-600 dark:text-violet-300">
            <i class="fa-solid text-[11px]" :class="etapa.icone" aria-hidden="true" />
          </span>
          <span class="truncate">{{ etapa.rotulo }}</span>
        </span>
        <span class="font-medium tabular-nums">{{ etapa.valor }}</span>
      </div>
      <div class="mt-2 h-2.5 overflow-hidden rounded-full bg-muted">
        <div
          class="h-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 transition-[width] duration-500 dark:from-violet-500 dark:to-fuchsia-400"
          :style="{ width: largura(etapa.valor) }"
        />
      </div>
    </li>
  </ol>
</template>
