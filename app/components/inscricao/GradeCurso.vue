<script setup lang="ts">
// Grade do curso em PDF na matrícula (<InscricaoGradeCurso :curso modo />):
// bloco "Grade do curso" com o botão de baixar, que abre o PDF em outra aba.
// Curso sem grade (ou nenhum curso escolhido ainda): não aparece.
// - cartao: ao lado do formulário, no computador, com uma frase de apoio.
// - linha: em cima do formulário, no celular, mais baixo.
const props = withDefaults(defineProps<{
  curso: CursoPublico | null
  modo?: 'cartao' | 'linha'
}>(), { modo: 'cartao' })

const idTitulo = useId()
</script>

<template>
  <section
    v-if="props.curso?.gradeUrl"
    class="cartao-site"
    :class="props.modo === 'linha' ? 'flex flex-wrap items-center gap-x-3 gap-y-2.5 px-4 py-3' : 'p-4'"
    :aria-labelledby="idTitulo"
  >
    <!-- Na linha: título e botão lado a lado quando cabem; senão, o botão desce. -->
    <div class="flex min-w-0 items-center gap-3" :class="{ 'flex-[1_1_11rem]': props.modo === 'linha' }">
      <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600 ring-1 ring-inset ring-violet-600/10" aria-hidden="true">
        <i class="fa-regular fa-file-pdf text-[15px]" />
      </span>
      <div class="min-w-0">
        <h2 :id="idTitulo" class="text-[15px] font-medium leading-snug text-slate-950">Grade do curso</h2>
        <p class="text-[13px] leading-snug text-slate-600">Veja o que é ensinado no curso.</p>
      </div>
    </div>
    <a
      :href="props.curso.gradeUrl"
      target="_blank"
      rel="noopener"
      class="botao-site"
      :class="props.modo === 'linha' ? 'h-10 grow px-4 text-sm' : 'mt-3 h-11 w-full rounded-xl text-sm'"
    >
      <i class="fa-solid fa-download text-xs" aria-hidden="true" />
      Baixar a grade do curso (PDF)
      <span class="sr-only">(abre em outra aba)</span>
    </a>
  </section>
</template>
