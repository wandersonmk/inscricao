<script setup lang="ts">
// Detalhe de uma turma (abre ao clicar no cartão da página Turmas): dados do
// curso, números (aprovados, aguardando, pré-matrículas, receita) e as listas
// de alunos com WhatsApp, link para a ficha e CSV.
// Matrícula aberta: só aprovados e aguardando (pré-matrícula não se aplica).
import type { AlunoTurma, Turma } from '~/utils/turmasPainel'

const aberto = defineModel<boolean>({ default: false })
const props = defineProps<{ turma: Turma | null }>()

type Aba = 'aprovados' | 'aguardando' | 'pre'
const aba = ref<Aba>('aprovados')

/** Pré-matrícula só aparece com a matrícula fechada. */
const mostraPre = computed(() => !!props.turma && !props.turma.curso.matricula_aberta)

// Cada vez que abre, começa pela lista que tem gente (aprovados primeiro).
watch(() => [aberto.value, props.turma?.curso.id], () => {
  const t = props.turma
  if (!aberto.value || !t) return
  aba.value = t.aprovados.length || !(t.aguardando.length || (mostraPre.value && t.pre.length))
    ? 'aprovados'
    : t.aguardando.length ? 'aguardando' : 'pre'
})

const abas = computed(() => {
  const t = props.turma
  if (!t) return []
  const lista: { id: Aba, rotulo: string, total: number }[] = [
    { id: 'aprovados', rotulo: 'Pagamento aprovado', total: t.aprovados.length },
    { id: 'aguardando', rotulo: 'Aguardando pagamento', total: t.aguardando.length }
  ]
  if (mostraPre.value) lista.push({ id: 'pre', rotulo: 'Pré-matrículas', total: t.pre.length })
  return lista
})

const lista = computed<AlunoTurma[]>(() => {
  const t = props.turma
  if (!t) return []
  return aba.value === 'aprovados' ? t.aprovados : aba.value === 'aguardando' ? t.aguardando : t.pre
})

const detalhes = computed(() => {
  const c = props.turma?.curso
  if (!c) return []
  const carga = [c.carga_horas && `${c.carga_horas} horas`, c.encontros && `${c.encontros} encontros`].filter(Boolean).join(' · ')
  return [
    c.inicio && { icone: 'fa-regular fa-calendar', rotulo: 'Início', valor: `${formatarDiaMes(c.inicio)} (${formatarDiaSemana(c.inicio).toLowerCase()})` },
    c.agenda && { icone: 'fa-regular fa-calendar-check', rotulo: 'Dias', valor: c.agenda },
    c.horario && { icone: 'fa-regular fa-clock', rotulo: 'Horário', valor: c.horario },
    c.professor && { icone: 'fa-solid fa-chalkboard-user', rotulo: 'Professor', valor: c.professor },
    carga && { icone: 'fa-solid fa-hourglass-half', rotulo: 'Carga', valor: carga }
  ].filter(Boolean) as { icone: string, rotulo: string, valor: string }[]
})

/** Mesmo filtro na página Inscrições (para agir em lote lá). */
const linkInscricoes = computed(() => {
  const id = props.turma?.curso.id
  if (!id) return '/painel/inscricoes'
  if (aba.value === 'pre') return `/painel/inscricoes?curso=${id}&tipo=pre_matricula`
  return `/painel/inscricoes?curso=${id}&status=${aba.value === 'aprovados' ? 'pagamento_confirmado' : 'aguardando_pagamento'}`
})

function linhaDoAluno(a: AlunoTurma) {
  const partes = [formatarTelefone(a.whatsapp)]
  if (aba.value === 'aprovados') {
    if (a.pagamento_meio) partes.push(MEIO_PAGAMENTO[a.pagamento_meio] ?? a.pagamento_meio)
    if (a.pagamento_confirmado_em) partes.push(`pago em ${formatarDataHora(a.pagamento_confirmado_em)}`)
  }
  else partes.push(`inscrição em ${formatarDataHora(a.criada_em)}`)
  return partes.join(' · ')
}

/** Mensagem pronta para quem ainda não pagou. */
function textoCobranca(a: AlunoTurma) {
  const curso = props.turma?.curso.nome ?? 'o curso'
  return mensagemLinkPagamento({ nome: a.nome, curso: props.turma?.curso.nome, valor: a.valor, link: linkPagarMatricula(a.id) })
    || `Olá, ${a.nome.split(' ')[0]}! Tudo bem? Vi que você fez a matrícula em ${curso}, mas o pagamento ainda não caiu. Posso te ajudar a finalizar?`
}

function baixar() {
  const t = props.turma
  if (!t) return
  const sufixo = { aprovados: 'aprovados', aguardando: 'aguardando-pagamento', pre: 'pre-matriculas' }[aba.value]
  baixarCsvAlunos(lista.value, `${t.curso.nome}-${sufixo}`)
}
</script>

<template>
  <AppModal v-model="aberto" :titulo="props.turma?.curso.nome ?? 'Turma'" largura="xl">
    <template v-if="props.turma">
      <!-- Situação, valor e dados da turma -->
      <div class="flex flex-wrap items-center gap-2">
        <span class="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs" :class="props.turma.situacao.classe">{{ props.turma.situacao.texto }}</span>
        <span class="text-sm text-muted-foreground">
          Valor do curso: <span class="tabular-nums text-foreground">{{ props.turma.curso.valor === null ? 'não definido' : formatarMoeda(props.turma.curso.valor) }}</span>
        </span>
      </div>
      <dl v-if="detalhes.length" class="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <div v-for="d in detalhes" :key="d.rotulo" class="flex items-center gap-2">
          <i class="w-4 text-center text-xs text-violet-600 dark:text-violet-300" :class="d.icone" aria-hidden="true" />
          <dt class="sr-only">{{ d.rotulo }}</dt>
          <dd>{{ d.valor }}</dd>
        </div>
      </dl>

      <!-- Números -->
      <div class="mt-5 grid grid-cols-2 gap-3" :class="mostraPre ? 'lg:grid-cols-4' : 'lg:grid-cols-3'">
        <div class="numero">
          <p class="rotulo"><i class="fa-solid fa-user-check text-emerald-600 dark:text-emerald-300" aria-hidden="true" /> Pagamento aprovado</p>
          <p class="valor">
            {{ props.turma.aprovados.length }}<span v-if="props.turma.curso.vagas" class="text-sm text-muted-foreground"> de {{ props.turma.curso.vagas }}</span>
          </p>
          <p class="detalhe">
            {{ props.turma.restantes === null ? 'sem limite de vagas' : props.turma.restantes === 0 ? 'turma lotada' : props.turma.restantes === 1 ? 'resta 1 vaga' : `restam ${props.turma.restantes} vagas` }}
          </p>
        </div>
        <div class="numero">
          <p class="rotulo"><i class="fa-solid fa-hourglass-half text-amber-600 dark:text-amber-300" aria-hidden="true" /> Aguardando pagamento</p>
          <p class="valor">{{ props.turma.aguardando.length }}</p>
          <p class="detalhe">matrícula feita, sem pagar</p>
        </div>
        <div v-if="mostraPre" class="numero">
          <p class="rotulo"><i class="fa-solid fa-clipboard-list text-sky-600 dark:text-sky-300" aria-hidden="true" /> Pré-matrículas</p>
          <p class="valor">{{ props.turma.pre.length }}</p>
          <p class="detalhe">interesse, sem pagamento</p>
        </div>
        <div class="numero col-span-2 lg:col-span-1">
          <p class="rotulo"><i class="fa-solid fa-sack-dollar text-violet-600 dark:text-violet-300" aria-hidden="true" /> Receita</p>
          <p class="valor truncate">{{ formatarMoeda(props.turma.receita) }}</p>
          <p class="detalhe">das matrículas pagas</p>
        </div>
      </div>

      <div
        v-if="props.turma.curso.vagas"
        class="mt-3 flex h-2 overflow-hidden rounded-full bg-muted"
        role="img"
        :aria-label="`${props.turma.aprovados.length} de ${props.turma.curso.vagas} vagas ocupadas`"
      >
        <div class="h-full bg-gradient-to-r from-violet-600 to-fuchsia-500" :style="{ width: `${props.turma.ocupacao}%` }" />
        <div
          v-if="props.turma.aguardando.length && (props.turma.ocupacao ?? 0) < 100"
          class="h-full bg-amber-400/60"
          :style="{ width: `${Math.min((props.turma.aguardando.length / props.turma.curso.vagas) * 100, 100 - (props.turma.ocupacao ?? 0))}%` }"
        />
      </div>

      <!-- Listas -->
      <div class="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap gap-1 rounded-lg bg-muted p-1" role="tablist" aria-label="Alunos da turma">
          <button
            v-for="a in abas"
            :key="a.id"
            type="button"
            role="tab"
            :aria-selected="aba === a.id"
            class="inline-flex h-8 items-center gap-2 rounded-md px-3 text-sm transition-colors"
            :class="aba === a.id ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
            @click="aba = a.id"
          >
            {{ a.rotulo }}
            <span class="rounded-full bg-muted-foreground/15 px-1.5 text-[11px] tabular-nums">{{ a.total }}</span>
          </button>
        </div>
        <div class="flex items-center gap-1">
          <AppButton variant="ghost" size="sm" :to="linkInscricoes">
            <i class="fa-solid fa-list text-xs" aria-hidden="true" /> Ver em Inscrições
          </AppButton>
          <AppButton v-if="lista.length" variant="ghost" size="sm" @click="baixar">
            <i class="fa-solid fa-download text-xs" aria-hidden="true" /> Baixar lista
          </AppButton>
        </div>
      </div>

      <p v-if="!lista.length" class="mt-3 rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        {{ aba === 'aprovados' ? 'Ninguém com pagamento aprovado ainda.' : aba === 'aguardando' ? 'Ninguém aguardando pagamento.' : 'Nenhuma pré-matrícula para este curso.' }}
      </p>
      <ul v-else class="mt-3 divide-y divide-border overflow-hidden rounded-xl border border-border">
        <li v-for="(a, n) in lista" :key="a.id" class="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/40">
          <span class="w-5 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{{ n + 1 }}</span>
          <PainelAvatar :nome="a.nome" tamanho="sm" />
          <div class="min-w-0 flex-1">
            <NuxtLink :to="`/painel/inscricao/${a.id}`" class="block truncate text-sm hover:text-violet-700 dark:hover:text-violet-300">{{ a.nome }}</NuxtLink>
            <p class="truncate text-xs text-muted-foreground">{{ linhaDoAluno(a) }}</p>
          </div>
          <span v-if="a.valor !== null && aba !== 'pre'" class="hidden text-sm tabular-nums text-muted-foreground sm:block">{{ formatarMoeda(a.valor) }}</span>
          <PainelBotaoWhatsApp :numero="a.whatsapp" :nome="a.nome" :texto="aba === 'aguardando' ? textoCobranca(a) : undefined" />
        </li>
      </ul>
    </template>
  </AppModal>
</template>

<style scoped>
.numero {
  @apply rounded-xl border border-border bg-muted/40 px-4 py-3;
}
.rotulo {
  @apply flex items-center gap-1.5 text-xs text-muted-foreground;
}
.valor {
  @apply mt-1.5 text-2xl font-medium leading-none tabular-nums;
}
.detalhe {
  @apply mt-1.5 text-xs text-muted-foreground;
}
</style>
