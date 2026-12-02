<script setup lang="ts">
// Vagas da turma nos cartões do site (<InscricaoVagas :curso :tom />):
// "Restam 8 vagas" e a barra de ocupação na cor da turma. Poucas vagas em
// âmbar; lotada em vermelho. Turma sem limite de vagas: não aparece.
import type { TomTurma } from '~/constants/turmas'

const props = defineProps<{
  curso: CursoPublico
  tom?: TomTurma
}>()

const vagas = computed(() => situacaoVagas(props.curso))

const corTexto = computed(() => ({
  livre: 'text-slate-700',
  poucas: 'text-amber-700',
  lotada: 'text-rose-700'
}[vagas.value?.tipo ?? 'livre']))

const icone = computed(() => ({
  livre: 'fa-solid fa-user-group text-emerald-600',
  poucas: 'fa-solid fa-fire text-amber-500',
  lotada: 'fa-solid fa-lock text-rose-500'
}[vagas.value?.tipo ?? 'livre']))

const corBarra = computed(() => {
  if (vagas.value?.tipo === 'lotada') return 'bg-rose-400'
  if (vagas.value?.tipo === 'poucas') return 'bg-gradient-to-r from-amber-400 to-orange-500'
  return ['bg-gradient-to-r', props.tom?.faixa ?? 'from-violet-600 to-purple-500']
})

/** Ocupação em %, com um mínimo visível quando já há alguém. */
const largura = computed(() => {
  const v = vagas.value
  if (!v || !v.ocupadas) return '0%'
  return `${Math.max(6, Math.round((v.ocupadas / v.total) * 100))}%`
})
</script>

<template>
  <div v-if="vagas">
    <div class="flex items-center justify-between gap-3 text-xs">
      <span class="flex items-center gap-1.5" :class="corTexto">
        <i :class="icone" class="text-[11px]" aria-hidden="true" />
        {{ vagas.texto }}
      </span>
      <span class="tabular-nums text-slate-400">turma de {{ vagas.total }} {{ vagas.total === 1 ? 'aluno' : 'alunos' }}</span>
    </div>
    <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
      <div class="barra h-full rounded-full" :class="corBarra" :style="{ width: largura }" />
    </div>
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .barra {
    transition: width 0.6s ease-out;
  }
}
</style>
