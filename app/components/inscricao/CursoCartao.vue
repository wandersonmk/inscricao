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
const vagas = computed(() => situacaoVagas(props.curso))
const encerrada = computed(() => props.curso.matriculasEncerradas)
/** Lotada ou encerrada (a equipe fechou a matrícula): sem matrícula nova. */
const lotada = computed(() => encerrada.value || vagas.value?.tipo === 'lotada')
/** Grade em PDF: só o aviso de que ela está na matrícula (o botão de baixar fica lá). */
const gradeNaMatricula = computed(() => !!props.curso.gradeUrl && props.curso.aceitaMatricula)
</script>

<template>
  <article
    class="cartao-site relative flex h-full flex-col overflow-hidden"
    :class="{ 'fundo-turma': props.tom && !lotada }"
    :style="props.tom ? { '--tom': tom.rgb } : undefined"
  >
    <span v-if="props.tom" class="absolute inset-x-0 top-0 h-1 bg-gradient-to-r" :class="tom.faixa" aria-hidden="true" />
    <div class="flex items-center justify-between gap-3 border-b border-slate-900/[0.06] px-6 py-4">
      <span class="flex items-center gap-2.5 text-sm text-slate-500">
        <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br text-white" :class="[tom.faixa, tom.sombra]" aria-hidden="true">
          <i class="fa-solid fa-graduation-cap text-[13px]" />
        </span>
        {{ encerrada ? 'Turma fechada' : lotada ? 'Turma completa' : 'Turma aberta' }}
      </span>
      <AppSelo v-if="encerrada" tom="perigo" icone="fa-solid fa-lock">Matrículas encerradas</AppSelo>
      <AppSelo v-else-if="lotada" tom="perigo" icone="fa-solid fa-lock">Turma esgotada</AppSelo>
      <AppSelo v-else-if="vagas?.tipo === 'poucas'" tom="aviso" ponto pulsar>Últimas vagas</AppSelo>
      <AppSelo v-else tom="sucesso" ponto pulsar>Matrícula aberta</AppSelo>
    </div>

    <div class="flex flex-1 flex-col px-6 pb-6 pt-5">
      <!-- Nível e o aviso da grade na mesma linha (cartão sem linha a mais). -->
      <div v-if="props.curso.nivel || gradeNaMatricula" class="mb-3 flex flex-wrap gap-1.5">
        <AppSelo v-if="props.curso.nivel" tom="marca" icone="fa-solid fa-signal">Nível {{ props.curso.nivel.toLowerCase() }}</AppSelo>
        <AppSelo v-if="gradeNaMatricula" icone="fa-regular fa-file-pdf" title="Para ver a grade do curso, clique em Quero me matricular">Grade do curso na matrícula</AppSelo>
      </div>
      <component :is="props.tituloTag" class="text-xl font-medium leading-snug tracking-tight text-slate-950">{{ props.curso.nome }}</component>
      <p v-if="props.curso.subtitulo" class="mt-1 text-sm text-slate-600">{{ props.curso.subtitulo }}</p>
      <p v-if="props.curso.professor" class="mt-3 flex items-center gap-2 text-sm text-slate-500">
        <i class="fa-solid fa-chalkboard-user text-[13px] text-slate-400" aria-hidden="true" />
        Professor: <span class="text-slate-800">{{ props.curso.professor }}</span>
      </p>

      <InscricaoCursoDetalhes :curso="props.curso" :colunas="props.colunasDetalhes" class="mt-5" />

      <div class="mt-auto">
        <InscricaoVagas v-if="!encerrada" :curso="props.curso" :tom="tom" class="mt-6" />
        <div class="my-6 border-t border-dashed border-slate-200" />
        <div class="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div v-if="props.curso.valor !== null" :class="{ 'opacity-60': lotada }">
            <p class="text-xs text-slate-500">Investimento</p>
            <p class="mt-1 text-[2.4rem] font-medium leading-none tracking-[-0.03em] text-slate-950 tabular-nums">{{ formatarMoeda(props.curso.valor) }}</p>
            <p v-if="textoParcelas(props.curso)" class="mt-2 text-sm text-slate-600">
              ou em até <span class="font-medium" :class="tom.texto">{{ textoParcelas(props.curso) }}</span> no cartão
            </p>
          </div>
          <AppPagamentos />
        </div>

        <template v-if="!lotada">
          <NuxtLink :to="`/matricula?curso=${props.curso.id}`" class="botao-site group mt-6 h-12 w-full rounded-xl">
            Quero me matricular
            <i class="fa-solid fa-arrow-right text-sm transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </NuxtLink>
          <p class="mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-500">
            <i class="fa-solid fa-lock text-[10px]" aria-hidden="true" />
            Pagamento seguro pelo Asaas
          </p>
        </template>
        <template v-else>
          <NuxtLink
            v-if="props.curso.aceitaPreMatricula"
            to="/pre-matricula"
            class="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-white text-[15px] text-slate-800 ring-1 ring-inset ring-slate-900/10 transition-[background-color,transform] duration-200 hover:bg-slate-50 motion-safe:active:scale-[0.98]"
          >
            <i class="fa-regular fa-bell text-sm text-violet-600" aria-hidden="true" />
            Entrar na lista de espera
          </NuxtLink>
          <p class="mt-3 text-center text-xs text-slate-500">
            {{ encerrada ? 'As matrículas desta turma estão encerradas.' : 'As vagas desta turma acabaram.' }}{{ props.curso.aceitaPreMatricula ? ' Deixe seu interesse e avisamos da próxima.' : '' }}
          </p>
        </template>
      </div>
    </div>
  </article>
</template>

<style scoped>
/* Várias turmas: degradê bem suave da cor da turma (igual ao cartão do topo). */
.fundo-turma {
  background-image: linear-gradient(160deg, rgb(var(--tom) / 0.09) 0%, rgb(var(--tom) / 0.035) 40%, rgb(255 255 255 / 0) 80%);
}
</style>
