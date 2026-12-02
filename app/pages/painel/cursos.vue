<script setup lang="ts">
definePageMeta({ layout: 'painel', middleware: 'equipe' })
useHead({ title: 'Cursos' })

const supabase = useSupabase()

const cursos = ref<Curso[]>([])
const carregando = ref(true)
const erro = ref('')

const modalAberto = ref(false)
const editando = ref<Curso | null>(null)

const removendo = ref<Curso | null>(null)
const removendoAberto = computed({
  get: () => removendo.value !== null,
  set: (aberto) => { if (!aberto) removendo.value = null }
})
const excluindo = ref(false)
const erroExclusao = ref('')

async function carregar() {
  carregando.value = true
  erro.value = ''
  const { data, error } = await supabase.from('academy_cursos').select('*').order('ordem').order('nome')
  carregando.value = false
  if (error) erro.value = 'Não foi possível carregar os cursos. Tente de novo.'
  else cursos.value = data as Curso[]
}
onMounted(carregar)

function novo() {
  editando.value = null
  modalAberto.value = true
}

function editar(curso: Curso) {
  editando.value = curso
  modalAberto.value = true
}

function aoSalvar(curso: Curso) {
  const i = cursos.value.findIndex(c => c.id === curso.id)
  if (i >= 0) cursos.value[i] = curso
  else cursos.value.push(curso)
  cursos.value.sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR'))
}

async function excluir() {
  if (!removendo.value) return
  excluindo.value = true
  erroExclusao.value = ''
  const { error } = await supabase.from('academy_cursos').delete().eq('id', removendo.value.id)
  excluindo.value = false
  if (error) {
    erroExclusao.value = 'Não foi possível excluir. Tente de novo.'
    return
  }
  cursos.value = cursos.value.filter(c => c.id !== removendo.value?.id)
  removendo.value = null
}

/** Por que a matrícula marcada como aberta ainda não aparece no link. */
function pendenciaMatricula(curso: Curso) {
  if (!curso.matricula_aberta) return ''
  if (curso.valor === null) return 'Falta o valor'
  if (!curso.link_pagamento) return 'Falta o link'
  return ''
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold">Cursos</h1>
        <p class="mt-1 text-sm text-muted-foreground">O que aparece nos links de pré-matrícula e de matrícula.</p>
      </div>
      <AppButton @click="novo">
        <i class="fa-solid fa-plus text-xs" aria-hidden="true" /> Novo curso
      </AppButton>
    </div>

    <p v-if="erro" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-300">
      {{ erro }}
      <button type="button" class="ml-2 underline" @click="carregar">Tentar de novo</button>
    </p>

    <div v-if="carregando" class="grid gap-3 lg:grid-cols-2">
      <div v-for="n in 4" :key="n" class="h-36 animate-pulse rounded-2xl bg-card" />
    </div>

    <div v-else-if="!cursos.length && !erro" class="rounded-2xl border border-dashed border-border px-6 py-16 text-center">
      <i class="fa-solid fa-book-open text-2xl text-muted-foreground" aria-hidden="true" />
      <p class="mt-3 text-sm text-muted-foreground">Nenhum curso cadastrado. Sem cursos, a pré-matrícula pergunta direto qual curso a pessoa quer, e a matrícula fica fechada.</p>
      <AppButton class="mt-5" @click="novo">Cadastrar o primeiro curso</AppButton>
    </div>

    <div v-else class="grid items-start gap-3 lg:grid-cols-2">
      <article v-for="curso in cursos" :key="curso.id" class="rounded-2xl border border-border bg-card p-5">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h2 class="font-medium">{{ curso.nome }}</h2>
            <p class="mt-1 text-sm text-muted-foreground">{{ curso.valor === null ? 'Sem valor' : formatarMoeda(curso.valor) }}</p>
          </div>
          <div class="flex shrink-0 gap-1">
            <AppButton variant="ghost" size="sm" aria-label="Editar curso" @click="editar(curso)">
              <i class="fa-solid fa-pen text-xs" aria-hidden="true" />
            </AppButton>
            <AppButton variant="ghost" size="sm" aria-label="Excluir curso" @click="removendo = curso">
              <i class="fa-solid fa-trash text-xs text-red-300" aria-hidden="true" />
            </AppButton>
          </div>
        </div>

        <div class="mt-4 flex flex-wrap gap-2 text-xs">
          <span
            class="rounded-full border px-2.5 py-0.5"
            :class="curso.mostrar_na_pre_matricula ? 'border-sky-500/30 bg-sky-500/10 text-sky-300' : 'border-border text-muted-foreground'"
          >
            {{ curso.mostrar_na_pre_matricula ? 'Na pré-matrícula' : 'Fora da pré-matrícula' }}
          </span>
          <span
            class="rounded-full border px-2.5 py-0.5"
            :class="curso.matricula_aberta && !pendenciaMatricula(curso) ? 'border-green-500/30 bg-green-500/10 text-green-300' : 'border-border text-muted-foreground'"
          >
            {{ curso.matricula_aberta ? 'Matrícula aberta' : 'Matrícula fechada' }}
          </span>
          <span v-if="pendenciaMatricula(curso)" class="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-amber-300">
            {{ pendenciaMatricula(curso) }}: não aparece no link
          </span>
        </div>

        <p v-if="curso.link_pagamento" class="mt-3 truncate text-xs text-muted-foreground">
          <i class="fa-solid fa-link mr-1" aria-hidden="true" />{{ curso.link_pagamento }}
        </p>
      </article>
    </div>

    <PainelCursoModal v-model="modalAberto" :curso="editando" @salvo="aoSalvar" />

    <AppModal v-model="removendoAberto" titulo="Excluir curso" :travado="excluindo">
      <div v-if="removendo" class="space-y-3 text-sm">
        <p>Excluir <strong class="font-medium">{{ removendo.nome }}</strong>?</p>
        <ul class="list-disc space-y-1 pl-5 text-muted-foreground">
          <li>O curso some dos links de pré-matrícula e de matrícula.</li>
          <li>As inscrições já feitas continuam no painel, com o nome e o valor do curso.</li>
          <li>Para só pausar, edite o curso e desmarque as opções.</li>
        </ul>
        <p v-if="erroExclusao" role="alert" class="text-red-300">{{ erroExclusao }}</p>
      </div>
      <template #rodape>
        <AppButton variant="ghost" :disabled="excluindo" @click="removendo = null">Cancelar</AppButton>
        <AppButton variant="destructive" :loading="excluindo" @click="excluir">Excluir curso</AppButton>
      </template>
    </AppModal>
  </div>
</template>
