<script setup lang="ts">
// Cartão de um curso com matrícula aberta (<InscricaoCursoCartao :curso />):
// nome, nível, professor, detalhes da turma, valor, parcelas e o botão.
// Usado no topo do início (uma turma) e na seção "Turmas abertas" (várias).
import { TONS_TURMA, type TomTurma } from '~/constants/turmas'

const props = withDefaults(defineProps<{
  curso: CursoPublico
  /** h2 no topo do início (logo abaixo do h1); h3 dentro de uma seção. */
  tituloTag?: 'h2' | 'h3'
  /** Cor da turma (várias turmas: a mesma do cartão do topo). */
  tom?: TomTurma
  /** Detalhes em 1 coluna quando o cartão é estreito (3 turmas lado a lado). */
  colunasDetalhes?: 1 | 2
}>(), { tituloTag: 'h3', tom: undefined, colunasDetalhes: 2 })

const tom = computed(() => props.tom ?? TONS_TURMA[0]!)
</script>

<template>
  <article class="cartao-site relative flex h-full flex-col overflow-hidden">
    <span v-if="props.tom" class="absolute inset-x-0 top-0 h-1 bg-gradient-to-r" :class="tom.faixa" aria-hidden="true" />
    <div class="flex items-center justify-between gap-3 border-b border-slate-900/[0.06] px-6 py-4">
      <span class="flex items-center gap-2.5 text-sm text-slate-500">
        <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br text-white" :class="[tom.faixa, tom.sombra]" aria-hidden="true">
          <i class="fa-solid fa-graduation-cap text-[13px]" />
        </span>
        Turma aberta
      </span>
      <AppSelo tom="sucesso" ponto>Matrícula aberta</AppSelo>
    </div>

    <div class="flex flex-1 flex-col px-6 pb-6 pt-5">
      <div v-if="props.curso.nivel" class="mb-3">
        <AppSelo tom="marca" icone="fa-solid fa-signal">Nível {{ props.curso.nivel.toLowerCase() }}</AppSelo>
      </div>
      <component :is="props.tituloTag" class="text-xl font-medium leading-snug tracking-tight text-slate-950">{{ props.curso.nome }}</component>
      <p v-if="props.curso.subtitulo" class="mt-1 text-sm text-slate-600">{{ props.curso.subtitulo }}</p>
      <p v-if="props.curso.professor" class="mt-3 flex items-center gap-2 text-sm text-slate-500">
        <i class="fa-solid fa-chalkboard-user text-[13px] text-slate-400" aria-hidden="true" />
        Professor: <span class="text-slate-800">{{ props.curso.professor }}</span>
      </p>

      <InscricaoCursoDetalhes :curso="props.curso" :colunas="props.colunasDetalhes" class="mt-5" />

      <div class="mt-auto">
        <div class="my-6 border-t border-dashed border-slate-200" />
        <div class="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div v-if="props.curso.valor !== null">
            <p class="text-xs text-slate-500">Investimento</p>
            <p class="mt-1 text-[2.4rem] font-medium leading-none tracking-[-0.03em] text-slate-950 tabular-nums">{{ formatarMoeda(props.curso.valor) }}</p>
            <p v-if="props.curso.parcelas && props.curso.parcelas > 1" class="mt-2 text-sm text-slate-600">
              ou em até <span class="font-medium" :class="tom.texto">{{ props.curso.parcelas }}x sem juros</span> no cartão
            </p>
          </div>
          <AppPagamentos />
        </div>

        <NuxtLink :to="`/matricula?curso=${props.curso.id}`" class="botao-site group mt-6 h-12 w-full rounded-xl">
          Quero me matricular
          <i class="fa-solid fa-arrow-right text-sm transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </NuxtLink>
        <p class="mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-500">
          <i class="fa-solid fa-lock text-[10px]" aria-hidden="true" />
          Pagamento processado pela InfinitePay
        </p>
      </div>
    </div>
  </article>
</template>
