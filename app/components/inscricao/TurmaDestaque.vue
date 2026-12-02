<script setup lang="ts">
// Uma turma em destaque no topo do início, quando há várias abertas
// (<InscricaoTurmaDestaque :curso :tom />): cada curso no seu próprio cartão,
// com a sua cor, o chapéu ao lado do nome, detalhes curtos, valor e o botão.
import type { TomTurma } from '~/constants/turmas'

const props = defineProps<{
  curso: CursoPublico
  tom: TomTurma
}>()

// Só o essencial numa linha; dias e professor ficam na seção "Turmas abertas".
const detalhes = computed(() => {
  const c = props.curso
  const carga = [c.cargaHoras && `${c.cargaHoras} horas`, c.encontros && `${c.encontros} encontros`].filter(Boolean).join(' · ')
  return [
    carga && { icone: 'fa-solid fa-hourglass-half', texto: carga },
    c.inicio && { icone: 'fa-regular fa-calendar', texto: `Início ${formatarDia(c.inicio).slice(0, 5)}` },
    c.horario && { icone: 'fa-regular fa-clock', texto: c.horario }
  ].filter(Boolean) as { icone: string, texto: string }[]
})
</script>

<template>
  <article class="cartao-site cartao-elevar relative flex h-full flex-col overflow-hidden">
    <span class="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r" :class="props.tom.faixa" aria-hidden="true" />

    <div class="flex flex-1 flex-col px-5 pb-4 pt-5">
      <div class="flex items-center gap-2.5">
        <span
          class="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-gradient-to-br text-white"
          :class="[props.tom.faixa, props.tom.sombra]"
          aria-hidden="true"
        >
          <i class="fa-solid fa-graduation-cap text-[11px]" />
        </span>
        <h3 class="min-w-0 text-[15px] font-medium leading-snug tracking-tight text-slate-950">{{ props.curso.nome }}</h3>
      </div>
      <p v-if="props.curso.subtitulo" class="mt-2 text-[13px] leading-snug text-slate-500">{{ props.curso.subtitulo }}</p>
      <p v-else-if="props.curso.nivel" class="mt-2 text-[13px] leading-snug text-slate-500">Nível {{ props.curso.nivel.toLowerCase() }}</p>

      <ul v-if="detalhes.length" class="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
        <li v-for="d in detalhes" :key="d.icone" class="flex items-center gap-1.5 whitespace-nowrap">
          <i class="text-[11px] text-slate-400" :class="d.icone" aria-hidden="true" />
          {{ d.texto }}
        </li>
      </ul>

      <!-- Valor e botão sempre no pé: alinhados entre os cartões lado a lado -->
      <div class="mt-auto pt-4">
        <div class="flex items-center justify-between gap-3 border-t border-dashed border-slate-200 pt-3.5">
          <div v-if="props.curso.valor !== null" class="min-w-0">
            <p class="text-lg font-medium leading-tight tracking-[-0.01em] text-slate-950 tabular-nums">{{ formatarMoeda(props.curso.valor) }}</p>
            <p v-if="props.curso.parcelas && props.curso.parcelas > 1" class="text-[11px] text-slate-500">
              até <span :class="props.tom.texto">{{ props.curso.parcelas }}x sem juros</span>
            </p>
          </div>
          <NuxtLink
            :to="`/matricula?curso=${props.curso.id}`"
            class="botao-site group h-9 shrink-0 gap-1.5 px-4 text-[13px]"
            :aria-label="`Matricular-se no ${props.curso.nome}`"
          >
            Matricular-se
            <i class="fa-solid fa-arrow-right text-[11px] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </NuxtLink>
        </div>
      </div>
    </div>
  </article>
</template>
