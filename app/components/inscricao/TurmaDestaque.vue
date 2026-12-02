<script setup lang="ts">
// Uma turma em destaque no topo do início, quando há várias
// (<InscricaoTurmaDestaque :curso :tom />): cada curso no seu próprio cartão,
// com a sua cor, nível, detalhes curtos, vagas, valor e o botão.
// Turma lotada: o botão vira "lista de espera" (pré-matrícula) ou some.
import type { TomTurma } from '~/constants/turmas'

const props = defineProps<{
  curso: CursoPublico
  tom: TomTurma
}>()

const vagas = computed(() => situacaoVagas(props.curso))
const lotada = computed(() => vagas.value?.tipo === 'lotada')

// Só o essencial; dias e professor ficam na seção "Turmas abertas".
const detalhes = computed(() => {
  const c = props.curso
  const carga = [c.cargaHoras && `${c.cargaHoras} horas`, c.encontros && `${c.encontros} encontros`].filter(Boolean).join(' · ')
  return [
    c.inicio && { icone: 'fa-regular fa-calendar', texto: `Início ${formatarDiaMes(c.inicio)}` },
    c.horario && { icone: 'fa-regular fa-clock', texto: c.horario },
    carga && { icone: 'fa-solid fa-hourglass-half', texto: carga }
  ].filter(Boolean) as { icone: string, texto: string }[]
})
</script>

<template>
  <!-- Sem h-full: na fileira (flex-wrap) os cartões esticam juntos e ficam da mesma altura. -->
  <article
    class="cartao-site relative flex flex-col overflow-hidden"
    :class="lotada ? 'bg-slate-50/80' : 'cartao-elevar'"
  >
    <span class="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r" :class="[props.tom.faixa, { 'opacity-40': lotada }]" aria-hidden="true" />

    <div class="flex flex-1 flex-col px-5 pb-5 pt-5">
      <!-- Ícone na cor da turma + selos: nível e situação (Aberta / Últimas vagas / Turma esgotada) -->
      <div class="flex items-start justify-between gap-3">
        <span
          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-white"
          :class="[props.tom.faixa, lotada ? 'opacity-50' : props.tom.sombra]"
          aria-hidden="true"
        >
          <i class="fa-solid fa-graduation-cap text-[13px]" />
        </span>
        <div class="flex flex-wrap items-center justify-end gap-1.5">
          <AppSelo v-if="props.curso.nivel" tom="marca" icone="fa-solid fa-signal">{{ props.curso.nivel }}</AppSelo>
          <AppSelo v-if="lotada" tom="perigo" icone="fa-solid fa-lock">Turma esgotada</AppSelo>
          <AppSelo v-else-if="vagas?.tipo === 'poucas'" tom="aviso" ponto pulsar>Últimas vagas</AppSelo>
          <AppSelo v-else tom="sucesso" ponto pulsar>Aberta</AppSelo>
        </div>
      </div>

      <h3 class="mt-4 text-[17px] font-medium leading-snug tracking-tight text-slate-950">{{ props.curso.nome }}</h3>
      <p v-if="props.curso.subtitulo" class="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-slate-500">{{ props.curso.subtitulo }}</p>

      <ul v-if="detalhes.length" class="mt-4 space-y-1.5 text-[13px] text-slate-600">
        <li v-for="d in detalhes" :key="d.icone" class="flex items-center gap-2">
          <i class="w-4 text-center text-[12px] text-slate-400" :class="d.icone" aria-hidden="true" />
          {{ d.texto }}
        </li>
      </ul>

      <!-- Vagas, valor e botão sempre no pé: alinhados entre os cartões lado a lado -->
      <div class="mt-auto pt-5">
        <InscricaoVagas :curso="props.curso" :tom="props.tom" class="mb-4" />

        <div class="flex items-end justify-between gap-3 border-t border-dashed border-slate-200 pt-4">
          <div v-if="props.curso.valor !== null" class="min-w-0" :class="{ 'opacity-60': lotada }">
            <p class="text-xl font-medium leading-none tracking-[-0.02em] text-slate-950 tabular-nums">{{ formatarMoeda(props.curso.valor) }}</p>
            <p v-if="textoParcelas(props.curso)" class="mt-1.5 text-[11px] text-slate-500">
              ou até <span :class="props.tom.texto">{{ textoParcelas(props.curso) }}</span>
            </p>
          </div>

          <NuxtLink
            v-if="!lotada"
            :to="`/matricula?curso=${props.curso.id}`"
            class="botao-site group h-10 shrink-0 gap-1.5 px-4 text-[13px]"
            :aria-label="`Matricular-se no ${props.curso.nome}`"
          >
            Matricular-se
            <i class="fa-solid fa-arrow-right text-[11px] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </NuxtLink>
          <NuxtLink
            v-else-if="props.curso.aceitaPreMatricula"
            to="/pre-matricula"
            class="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] text-slate-700 ring-1 ring-inset ring-slate-900/10 transition-[background-color,transform] duration-200 hover:bg-slate-50 motion-safe:active:scale-[0.97]"
            :aria-label="`Entrar na lista de espera do ${props.curso.nome}`"
          >
            <i class="fa-regular fa-bell text-[11px] text-violet-600" aria-hidden="true" />
            Lista de espera
          </NuxtLink>
        </div>
      </div>
    </div>
  </article>
</template>
