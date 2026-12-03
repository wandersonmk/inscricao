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
// Grade em PDF: só o aviso de que ela está na matrícula (o botão de baixar fica lá).
const detalhes = computed(() => {
  const c = props.curso
  const carga = [c.cargaHoras && `${c.cargaHoras} horas`, c.encontros && `${c.encontros} encontros`].filter(Boolean).join(' · ')
  return [
    c.inicio && { icone: 'fa-regular fa-calendar', texto: `Início ${formatarDiaMes(c.inicio)}` },
    c.horario && { icone: 'fa-regular fa-clock', texto: c.horario },
    carga && { icone: 'fa-solid fa-hourglass-half', texto: carga },
    c.gradeUrl && c.aceitaMatricula && {
      icone: 'fa-regular fa-file-pdf',
      texto: 'Grade do curso na matrícula',
      dica: 'Para ver a grade do curso, clique em Matricular-se'
    }
  ].filter(Boolean) as { icone: string, texto: string, dica?: string }[]
})
</script>

<template>
  <!-- Sem h-full: na fileira (flex-wrap) os cartões esticam juntos e ficam da mesma altura.
       Formato baixo e largo: ícone ao lado do nome, selos na linha do nome e
       os detalhes em etiquetas lado a lado. -->
  <article
    class="turma cartao-site relative flex flex-col overflow-hidden"
    :class="lotada ? 'esgotada' : 'cartao-elevar'"
  >
    <!-- Faixa e um véu bem leve da cor da turma no alto do cartão -->
    <span class="absolute inset-x-0 top-0 h-1 bg-gradient-to-r" :class="[props.tom.faixa, { 'opacity-40': lotada }]" aria-hidden="true" />
    <span class="veu pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-br" :class="props.tom.faixa" aria-hidden="true" />

    <div class="relative flex flex-1 flex-col px-5 pb-4 pt-[18px]">
      <!-- Ícone + nome com os selos (situação e nível) na mesma linha: cartão
           mais baixo. Só quebra para baixo do nome se não couber. -->
      <div class="flex items-center gap-3">
        <span
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white"
          :class="[props.tom.faixa, lotada ? 'opacity-50' : props.tom.sombra]"
          aria-hidden="true"
        >
          <i class="fa-solid fa-graduation-cap text-[14px]" />
        </span>
        <div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <h3 class="min-w-0 text-[17px] font-medium leading-tight tracking-[-0.015em] text-slate-950">{{ props.curso.nome }}</h3>
          <AppSelo v-if="lotada" tom="perigo" icone="fa-solid fa-lock">Turma esgotada</AppSelo>
          <AppSelo v-else-if="vagas?.tipo === 'poucas'" tom="aviso" ponto pulsar>Últimas vagas</AppSelo>
          <AppSelo v-else tom="sucesso" ponto pulsar>Aberta</AppSelo>
          <AppSelo v-if="props.curso.nivel" tom="marca" icone="fa-solid fa-signal">{{ props.curso.nivel }}</AppSelo>
        </div>
      </div>

      <!-- Uma linha só: o texto inteiro aparece ao parar o mouse (title). -->
      <p v-if="props.curso.subtitulo" class="mt-2.5 truncate text-sm text-slate-500" :title="props.curso.subtitulo">{{ props.curso.subtitulo }}</p>

      <!-- Detalhes em etiquetas, lado a lado -->
      <ul v-if="detalhes.length" class="mt-2.5 flex flex-wrap gap-1.5 text-xs text-slate-700">
        <li
          v-for="d in detalhes"
          :key="d.icone"
          class="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-[3px] ring-1 ring-inset ring-slate-900/[0.08]"
          :title="d.dica"
        >
          <i class="text-[11px]" :class="[d.icone, props.tom.texto]" aria-hidden="true" />
          {{ d.texto }}
        </li>
      </ul>

      <!-- Vagas, valor e botão sempre no pé: alinhados entre os cartões lado a lado -->
      <div class="mt-auto pt-3">
        <InscricaoVagas :curso="props.curso" :tom="props.tom" class="mb-3" />

        <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5 border-t border-slate-900/[0.07] pt-3">
          <div v-if="props.curso.valor !== null" class="min-w-0" :class="{ 'opacity-60': lotada }">
            <p class="text-[22px] font-medium leading-none tracking-[-0.025em] text-slate-950 tabular-nums">{{ formatarMoeda(props.curso.valor) }}</p>
            <p v-if="textoParcelas(props.curso)" class="mt-1 text-xs text-slate-500">
              ou até <span :class="props.tom.texto">{{ textoParcelas(props.curso) }}</span>
            </p>
          </div>

          <NuxtLink
            v-if="!lotada"
            :to="`/matricula?curso=${props.curso.id}`"
            class="botao-site group h-10 shrink-0 gap-1.5 px-5 text-sm"
            :aria-label="`Matricular-se no ${props.curso.nome}`"
          >
            Matricular-se
            <i class="fa-solid fa-arrow-right text-xs transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </NuxtLink>
          <NuxtLink
            v-else-if="props.curso.aceitaPreMatricula"
            to="/pre-matricula"
            class="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-white px-5 text-sm text-slate-700 ring-1 ring-inset ring-slate-900/10 transition-[background-color,transform] duration-200 hover:bg-slate-50 motion-safe:active:scale-[0.97]"
            :aria-label="`Entrar na lista de espera do ${props.curso.nome}`"
          >
            <i class="fa-regular fa-bell text-xs text-violet-600" aria-hidden="true" />
            Lista de espera
          </NuxtLink>
        </div>
      </div>
    </div>
  </article>
</template>

<style scoped>
/* Véu da cor da turma: bem fraco e sumindo para baixo. */
.veu {
  opacity: 0.08;
  mask-image: linear-gradient(to bottom, black, transparent);
}
/* Turma esgotada: fundo acinzentado e sem o véu colorido. */
.esgotada {
  background-color: rgb(248 250 252);
}
.esgotada .veu {
  display: none;
}
/* No hover o véu acende um pouco. */
@media (prefers-reduced-motion: no-preference) {
  .veu {
    transition: opacity 0.3s ease;
  }
}
.turma:hover .veu {
  opacity: 0.13;
}
</style>
