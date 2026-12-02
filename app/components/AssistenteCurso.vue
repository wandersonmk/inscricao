<script setup lang="ts">
// Cartão de um curso dentro da resposta do assistente (<AssistenteCurso :curso :tom />):
// nome, nível, resumo da turma, valor, parcelas e o botão. Tudo vem do
// cadastro do curso (GET /api/cursos), nunca do texto da IA.
// Fundo com um degradê leve da cor do curso (claro e escuro).
import type { CursoPublico } from '#shared/types/academy'
import type { TomCursoChat } from '~/constants/turmas'

const props = withDefaults(defineProps<{
  curso: CursoPublico
  tom: TomCursoChat
  /** Painel: o botão abre o site em outra aba (não sai do painel). */
  novaAba?: boolean
}>(), { novaAba: false })

const vagas = computed(() => situacaoVagas(props.curso))
const parcelas = computed(() => textoParcelas(props.curso))

const detalhes = computed(() => {
  const c = props.curso
  const carga = [c.encontros && `${c.encontros} encontros`, c.cargaHoras && `${c.cargaHoras} horas`].filter(Boolean).join(' · ')
  const quando = [c.agenda, c.horario].filter(Boolean).join(' · ')
  const dia = c.inicio ? formatarDiaSemana(c.inicio).toLowerCase() : ''
  return [
    carga && { icone: 'fa-solid fa-hourglass-half', texto: carga },
    quando && { icone: 'fa-regular fa-clock', texto: quando },
    c.inicio && { icone: 'fa-regular fa-calendar', texto: `Início em ${formatarDiaMes(c.inicio)}${dia ? ` (${dia})` : ''}` },
    c.professor && { icone: 'fa-solid fa-chalkboard-user', texto: `Professor: ${c.professor}` }
  ].filter(Boolean) as { icone: string, texto: string }[]
})

const destino = computed(() => (props.novaAba ? '_blank' : undefined))
</script>

<template>
  <article class="cartao-curso relative w-full overflow-hidden rounded-2xl border p-3.5 text-left" :style="{ '--tom': props.tom.rgb }">
    <!-- Nome, nível e vagas -->
    <div class="flex items-start gap-2.5">
      <span class="icone flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" :class="props.tom.texto" aria-hidden="true">
        <i class="fa-solid fa-graduation-cap text-[13px]" />
      </span>
      <div class="min-w-0 flex-1">
        <h3 class="break-words text-[15px] font-medium leading-snug text-foreground">{{ props.curso.nome }}</h3>
        <p v-if="props.curso.nivel || (vagas && vagas.tipo !== 'livre')" class="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span v-if="props.curso.nivel" class="selo inline-flex items-center gap-1 rounded-full px-2 py-0.5" :class="props.tom.texto">
            <i class="fa-solid fa-signal text-[9px]" aria-hidden="true" />{{ props.curso.nivel }}
          </span>
          <span
            v-if="vagas && vagas.tipo !== 'livre'"
            class="inline-flex items-center rounded-full px-2 py-0.5"
            :class="vagas.tipo === 'lotada' ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'bg-amber-500/15 text-amber-800 dark:text-amber-200'"
          >{{ vagas.texto }}</span>
        </p>
      </div>
    </div>

    <!-- Resumo da turma -->
    <ul v-if="detalhes.length" class="mt-2.5 space-y-1 text-[13px] leading-snug text-muted-foreground">
      <li v-for="d in detalhes" :key="d.icone" class="flex items-start gap-2">
        <i class="mt-[3px] w-3.5 shrink-0 text-center text-[11px]" :class="[d.icone, props.tom.texto]" aria-hidden="true" />
        <span class="min-w-0 break-words">{{ d.texto }}</span>
      </li>
    </ul>

    <!-- Valor e botão -->
    <div
      v-if="props.curso.valor !== null || props.curso.aceitaMatricula || props.curso.aceitaPreMatricula"
      class="linha mt-3 flex flex-wrap items-end justify-between gap-x-3 gap-y-2.5 border-t pt-3"
    >
      <div v-if="props.curso.valor !== null" class="min-w-0" :class="{ 'opacity-60': vagas?.tipo === 'lotada' }">
        <p class="text-lg font-medium leading-none tracking-tight text-foreground tabular-nums">{{ formatarMoeda(props.curso.valor) }}</p>
        <p v-if="parcelas" class="mt-1 text-xs text-muted-foreground">ou até <span :class="props.tom.texto">{{ parcelas }}</span> no cartão</p>
      </div>

      <NuxtLink
        v-if="props.curso.aceitaMatricula"
        :to="`/matricula?curso=${props.curso.id}`"
        :target="destino"
        class="group inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-normal text-white transition-[background-color,transform] focus-visible:outline-none focus-visible:ring-4 motion-safe:active:scale-[0.97]"
        :class="props.tom.botao"
        :aria-label="`Matricular-se no ${props.curso.nome}`"
      >
        Matricular-se
        <i class="fa-solid fa-arrow-right text-[11px] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </NuxtLink>
      <NuxtLink
        v-else-if="props.curso.aceitaPreMatricula"
        to="/pre-matricula"
        :target="destino"
        class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-sm font-normal text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
        :aria-label="`${vagas?.tipo === 'lotada' ? 'Entrar na lista de espera do' : 'Fazer a pré-matrícula no'} ${props.curso.nome}`"
      >
        <i class="fa-regular fa-bell text-xs" :class="props.tom.texto" aria-hidden="true" />
        {{ vagas?.tipo === 'lotada' ? 'Lista de espera' : 'Pré-matrícula' }}
      </NuxtLink>
    </div>
  </article>
</template>

<style scoped>
/* Degradê bem leve da cor do curso sobre o fundo do cartão. */
.cartao-curso {
  border-color: rgb(var(--tom) / 0.3);
  background-color: hsl(var(--card));
  background-image: linear-gradient(135deg, rgb(var(--tom) / 0.14), rgb(var(--tom) / 0.05) 55%, rgb(var(--tom) / 0.02));
}
.icone {
  background-color: rgb(var(--tom) / 0.14);
}
.selo {
  background-color: rgb(var(--tom) / 0.1);
}
.linha {
  border-color: rgb(var(--tom) / 0.2);
}
</style>
