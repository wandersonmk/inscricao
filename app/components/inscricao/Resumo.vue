<script setup lang="ts">
// Resumo da matrícula ao lado do formulário (como o "resumo do pedido" de um
// checkout). Sem curso escolhido ainda, mostra um aviso no lugar.
const props = defineProps<{ curso: CursoPublico | null }>()
</script>

<template>
  <div class="cartao-site overflow-hidden">
    <Transition name="troca" mode="out-in">
      <div v-if="props.curso" :key="props.curso.id">
        <!-- No celular fica enxuto (curso e total); o resto aparece no computador. -->
        <div class="flex items-start justify-between gap-3 px-5 py-4 lg:py-5">
          <div class="min-w-0">
            <p class="text-xs text-slate-500">Curso</p>
            <p class="mt-1 break-words font-medium leading-snug text-slate-900">{{ props.curso.nome }}</p>
            <p v-if="props.curso.subtitulo" class="mt-0.5 hidden text-sm text-slate-500 lg:block">{{ props.curso.subtitulo }}</p>
          </div>
          <AppSelo tom="sucesso" ponto class="hidden shrink-0 lg:inline-flex">Matrícula aberta</AppSelo>
        </div>
        <InscricaoCursoDetalhes :curso="props.curso" :colunas="1" class="hidden border-t border-slate-900/[0.06] px-5 py-4 lg:grid" />
        <div v-if="props.curso.valor !== null" class="flex items-center justify-between gap-4 border-t border-dashed border-slate-200 bg-slate-50/70 px-5 py-3 lg:py-4">
          <span class="text-sm text-slate-600">Total</span>
          <span class="text-right">
            <span class="block text-xl font-medium tracking-tight text-slate-950 tabular-nums lg:text-2xl">{{ formatarMoeda(props.curso.valor) }}</span>
            <span v-if="props.curso.parcelas && props.curso.parcelas > 1" class="block text-xs text-violet-700">ou até {{ props.curso.parcelas }}x sem juros</span>
          </span>
        </div>
        <div class="hidden flex-wrap items-center justify-between gap-2 border-t border-slate-900/[0.06] px-5 py-3 lg:flex">
          <AppPagamentos />
          <span class="flex items-center gap-1.5 text-xs text-slate-500">
            <i class="fa-solid fa-lock text-[10px]" aria-hidden="true" /> InfinitePay
          </span>
        </div>
      </div>

      <div v-else key="vazio" class="flex items-center gap-4 p-5">
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 ring-1 ring-inset ring-violet-600/10">
          <i class="fa-solid fa-graduation-cap text-sm" aria-hidden="true" />
        </span>
        <p class="text-sm text-slate-600">Escolha o curso na primeira etapa para ver o valor aqui.</p>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.troca-enter-active,
.troca-leave-active {
  transition: opacity 0.2s ease;
}
.troca-enter-from,
.troca-leave-to {
  opacity: 0;
}
</style>
