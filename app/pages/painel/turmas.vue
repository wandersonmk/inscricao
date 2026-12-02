<script setup lang="ts">
// Turmas: como está cada curso, em cartões compactos (aprovados, vagas,
// aguardando e receita). Clicar no cartão abre o detalhe da turma com as
// listas de alunos (PainelTurmasDetalhe).
import TurmaDetalhe from '~/components/painel/turmas/Detalhe.vue'
import type { AlunoTurma, CursoTurma, Turma } from '~/utils/turmasPainel'

definePageMeta({ layout: 'painel', middleware: 'equipe' })
useHead({ title: 'Turmas' })

const supabase = useSupabase()
const cursos = ref<CursoTurma[]>([])
const inscricoes = ref<AlunoTurma[]>([])
const carregando = ref(true)
const erro = ref('')
const busca = ref('')
const mostrarEncerradas = ref(false)

async function carregar() {
  carregando.value = true
  erro.value = ''
  const [c, i] = await Promise.all([
    supabase
      .from('academy_cursos')
      .select('id, nome, valor, vagas, matricula_aberta, inicio, agenda, horario, professor, carga_horas, encontros, ordem')
      .order('ordem')
      .order('nome'),
    supabase
      .from('academy_inscricoes')
      .select('id, nome, whatsapp, tipo, status, curso_id, valor, pagamento_meio, pagamento_confirmado_em, criada_em')
      .not('curso_id', 'is', null)
      .limit(5000)
  ])
  carregando.value = false
  if (c.error || i.error) {
    erro.value = 'Não foi possível carregar as turmas. Tente de novo.'
    return
  }
  cursos.value = (c.data ?? []) as CursoTurma[]
  inscricoes.value = (i.data ?? []) as AlunoTurma[]
}
onMounted(carregar)

const hoje = hojeSaoPaulo()
const turmas = computed<Turma[]>(() => cursos.value.map(curso => montarTurma(curso, inscricoes.value, hoje)))

/** Curso fechado e sem ninguém: fica escondido (dá para mostrar no fim). */
function temMovimento(t: Turma) {
  return t.curso.matricula_aberta || t.aprovados.length > 0 || t.aguardando.length > 0
}

function semAcento(texto: string) {
  return texto.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
}

const visiveis = computed(() => {
  const termo = semAcento(busca.value.trim())
  return turmas.value.filter((t) => {
    if (!termo) return mostrarEncerradas.value || temMovimento(t)
    return [t.curso.nome, ...t.aprovados.map(a => a.nome), ...t.aguardando.map(a => a.nome)].some(n => semAcento(n).includes(termo))
  })
})
const escondidas = computed(() => turmas.value.filter(t => !temMovimento(t)).length)

const totais = computed(() => {
  const ts = turmas.value
  const comVagas = ts.filter(t => t.restantes !== null)
  return {
    alunos: ts.reduce((s, t) => s + t.aprovados.length, 0),
    aguardando: ts.reduce((s, t) => s + t.aguardando.length, 0),
    restantes: comVagas.length ? comVagas.reduce((s, t) => s + (t.restantes ?? 0), 0) : null,
    receita: ts.reduce((s, t) => s + t.receita, 0),
    abertas: ts.filter(t => t.curso.matricula_aberta && t.restantes !== 0).length
  }
})

// Detalhe: guarda só o id, então os números se atualizam junto com a lista.
const idAberto = ref<string | null>(null)
const detalheAberto = ref(false)
const turmaAberta = computed(() => turmas.value.find(t => t.curso.id === idAberto.value) ?? null)
function abrir(t: Turma) {
  idAberto.value = t.curso.id
  detalheAberto.value = true
}

/** Uma linha só: quando começa e quem dá a aula. */
function resumo(t: Turma) {
  const c = t.curso
  const partes: string[] = []
  if (c.inicio) partes.push(`Início ${formatarDiaMes(c.inicio)}`)
  if (c.horario) partes.push(c.horario)
  if (c.professor) partes.push(c.professor)
  return partes.join(' · ') || 'Turma sem data definida'
}

const AVATARES = 4
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold">Turmas</h1>
        <p class="mt-1 text-sm text-muted-foreground">Andamento de cada curso. Clique numa turma para ver os alunos.</p>
      </div>
      <div class="flex w-full flex-wrap items-center gap-2 sm:w-auto">
        <div class="relative flex-1 sm:w-72 sm:flex-none">
          <i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" />
          <input
            v-model="busca"
            type="search"
            placeholder="Buscar curso ou aluno"
            aria-label="Buscar curso ou aluno"
            class="h-10 w-full rounded-lg border border-border bg-secondary pl-9 pr-3 text-sm placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          >
        </div>
        <AppButton variant="outline" size="sm" class="h-10" :loading="carregando" @click="carregar">
          <i v-if="!carregando" class="fa-solid fa-rotate text-xs" aria-hidden="true" /> Atualizar
        </AppButton>
      </div>
    </div>

    <!-- Números gerais -->
    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <PainelKpi rotulo="Alunos com pagamento aprovado" icone="fa-user-check" tom="esmeralda" :valor="String(totais.alunos)" :detalhe="`${totais.abertas} ${totais.abertas === 1 ? 'turma aberta' : 'turmas abertas'}`" :carregando="carregando" :erro="!!erro" />
      <PainelKpi rotulo="Aguardando pagamento" icone="fa-hourglass-half" tom="ambar" :valor="String(totais.aguardando)" detalhe="matrículas feitas, ainda sem pagar" to="/painel/inscricoes?status=aguardando_pagamento" :carregando="carregando" :erro="!!erro" />
      <PainelKpi rotulo="Vagas livres" icone="fa-chair" tom="violeta" :valor="totais.restantes === null ? '—' : String(totais.restantes)" :detalhe="totais.restantes === null ? 'turmas sem limite de vagas' : 'somando as turmas com limite'" :carregando="carregando" :erro="!!erro" />
      <PainelKpi rotulo="Receita confirmada" icone="fa-sack-dollar" tom="indigo" :valor="formatarMoeda(totais.receita)" detalhe="valor das matrículas pagas" :carregando="carregando" :erro="!!erro" />
    </div>

    <p v-if="erro" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
      {{ erro }}
      <button type="button" class="ml-2 underline" @click="carregar">Tentar de novo</button>
    </p>

    <!-- Carregando -->
    <div v-if="carregando" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      <div v-for="n in 4" :key="n" class="h-44 rounded-2xl bg-muted motion-safe:animate-pulse" />
    </div>

    <div v-else-if="!visiveis.length && !erro" class="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-16 text-center text-sm text-muted-foreground">
      {{ busca ? 'Nenhuma turma ou aluno com essa busca.' : 'Nenhuma turma ainda. Cadastre os cursos em Cursos.' }}
    </div>

    <!-- Cartões compactos: clicar abre o detalhe -->
    <div v-else class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      <button
        v-for="t in visiveis"
        :key="t.curso.id"
        type="button"
        class="cartao-painel group flex flex-col p-4 text-left transition-[border-color,box-shadow,transform] duration-200 hover:border-violet-400/50 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 motion-safe:active:scale-[0.99]"
        :aria-label="`Ver a turma ${t.curso.nome}`"
        @click="abrir(t)"
      >
        <!-- Nome, situação e quando -->
        <div class="flex w-full items-start gap-3">
          <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-violet-600 ring-1 ring-inset ring-violet-500/15 dark:text-violet-200" aria-hidden="true">
            <i class="fa-solid fa-graduation-cap text-[13px]" />
          </span>
          <div class="min-w-0 flex-1">
            <h2 class="truncate text-[15px] font-medium leading-tight">{{ t.curso.nome }}</h2>
            <p class="mt-1 truncate text-xs text-muted-foreground">{{ resumo(t) }}</p>
          </div>
          <span class="shrink-0 rounded-full border px-2 py-0.5 text-[11px]" :class="t.situacao.classe">{{ t.situacao.texto }}</span>
        </div>

        <!-- Aprovados (e vagas) x receita -->
        <div class="mt-4 flex w-full items-end justify-between gap-3">
          <div>
            <p class="text-2xl font-medium leading-none tabular-nums">
              {{ t.aprovados.length }}<span v-if="t.curso.vagas" class="text-sm text-muted-foreground"> / {{ t.curso.vagas }}</span>
            </p>
            <p class="mt-1 text-xs text-muted-foreground">{{ t.aprovados.length === 1 ? 'aluno aprovado' : 'alunos aprovados' }}</p>
          </div>
          <div class="min-w-0 text-right">
            <p class="truncate text-sm tabular-nums">{{ formatarMoeda(t.receita) }}</p>
            <p class="mt-1 text-xs text-muted-foreground">receita · {{ t.curso.valor === null ? 'sem valor' : `${formatarMoeda(t.curso.valor)} cada` }}</p>
          </div>
        </div>

        <div v-if="t.curso.vagas" class="mt-3 flex h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <div class="h-full bg-gradient-to-r from-violet-600 to-fuchsia-500" :style="{ width: `${t.ocupacao}%` }" />
          <div
            v-if="t.aguardando.length && (t.ocupacao ?? 0) < 100"
            class="h-full bg-amber-400/60"
            :style="{ width: `${Math.min((t.aguardando.length / t.curso.vagas) * 100, 100 - (t.ocupacao ?? 0))}%` }"
          />
        </div>

        <!-- Rodapé: rostos dos aprovados, pendências e "ver turma" -->
        <div class="mt-3 flex w-full items-center gap-2 border-t border-border pt-3 text-xs">
          <div v-if="t.aprovados.length" class="flex -space-x-2" aria-hidden="true">
            <PainelAvatar v-for="a in t.aprovados.slice(0, AVATARES)" :key="a.id" :nome="a.nome" tamanho="xs" class="ring-2 ring-card" />
            <span v-if="t.aprovados.length > AVATARES" class="flex h-7 min-w-7 items-center justify-center rounded-full bg-muted px-1.5 text-[10px] tabular-nums text-muted-foreground ring-2 ring-card">
              +{{ t.aprovados.length - AVATARES }}
            </span>
          </div>
          <span v-else class="text-muted-foreground">Ninguém pagou ainda</span>
          <span v-if="t.aguardando.length" class="truncate text-amber-700 dark:text-amber-300">
            <i class="fa-solid fa-hourglass-half mr-1 text-[10px]" aria-hidden="true" />{{ t.aguardando.length }} aguardando
          </span>
          <span v-if="!t.curso.matricula_aberta && t.pre.length" class="truncate text-sky-700 dark:text-sky-300">
            <i class="fa-solid fa-clipboard-list mr-1 text-[10px]" aria-hidden="true" />{{ t.pre.length }} {{ t.pre.length === 1 ? 'pré-matrícula' : 'pré-matrículas' }}
          </span>
          <span class="ml-auto flex shrink-0 items-center gap-1 text-violet-700 dark:text-violet-300">
            Ver turma
            <i class="fa-solid fa-chevron-right text-[9px] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
        </div>
      </button>
    </div>

    <p v-if="!carregando && escondidas && !busca" class="text-center text-sm text-muted-foreground">
      <button type="button" class="underline-offset-2 hover:text-foreground hover:underline" @click="mostrarEncerradas = !mostrarEncerradas">
        {{ mostrarEncerradas ? 'Esconder' : 'Mostrar' }} {{ escondidas === 1 ? '1 curso fechado sem alunos' : `${escondidas} cursos fechados sem alunos` }}
      </button>
    </p>

    <TurmaDetalhe v-model="detalheAberto" :turma="turmaAberta" />
  </div>
</template>
