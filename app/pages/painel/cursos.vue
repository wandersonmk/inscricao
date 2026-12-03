<script setup lang="ts">
// Cursos do painel: cartões compactos (situação, valor, turma e pagamento) com
// ações em ícone: visualizar, editar, copiar link da matrícula e excluir.
// Dois botões de liga/desliga no cartão: matrículas (abertas/encerradas: o
// curso segue no site) e site (no site/oculto: some e o link não inscreve).
definePageMeta({ layout: 'painel', middleware: 'equipe' })
useHead({ title: 'Cursos' })

const supabase = useSupabase()

const cursos = ref<Curso[]>([])
/** Professores já usados nos cursos (opções do cadastro). */
const professores = computed(() => [...new Set(cursos.value.map(c => c.professor?.trim()).filter((n): n is string => !!n))])
const carregando = ref(true)
const erro = ref('')

const modalAberto = ref(false)
const editando = ref<Curso | null>(null)

const vendo = ref<Curso | null>(null)
const vendoAberto = computed({
  get: () => vendo.value !== null,
  set: (aberto) => { if (!aberto) vendo.value = null }
})

const removendo = ref<Curso | null>(null)
const removendoAberto = computed({
  get: () => removendo.value !== null,
  set: (aberto) => { if (!aberto) removendo.value = null }
})
const excluindo = ref(false)
const erroExclusao = ref('')

/** Vagas ocupadas (pagamento confirmado) por curso. */
const ocupadas = ref<Record<string, number>>({})

async function carregar() {
  carregando.value = true
  erro.value = ''
  const [{ data, error }, vagas] = await Promise.all([
    supabase.from('academy_cursos').select('*').order('ordem').order('nome'),
    supabase.rpc('academy_cursos_vagas')
  ])
  carregando.value = false
  if (error) erro.value = 'Não foi possível carregar os cursos. Tente de novo.'
  else cursos.value = data as Curso[]
  ocupadas.value = Object.fromEntries(((vagas.data ?? []) as { id: string, ocupadas: number }[]).map(v => [v.id, v.ocupadas]))
}

/** "8 de 20 vagas" / "Lotada" (só com vagas definidas). */
function vagasDoCurso(curso: Curso): { texto: string, lotada: boolean } | null {
  if (!curso.vagas) return null
  const usadas = ocupadas.value[curso.id] ?? 0
  const restam = Math.max(curso.vagas - usadas, 0)
  return restam
    ? { texto: `${restam} de ${curso.vagas} vagas livres`, lotada: false }
    : { texto: `Lotada (${curso.vagas} vagas)`, lotada: true }
}
onMounted(carregar)

function novo() {
  editando.value = null
  modalAberto.value = true
}

function editar(curso: Curso) {
  vendo.value = null
  editando.value = curso
  modalAberto.value = true
}

function aoSalvar(curso: Curso) {
  const i = cursos.value.findIndex(c => c.id === curso.id)
  if (i >= 0) cursos.value[i] = curso
  else cursos.value.push(curso)
  cursos.value.sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR'))
}

// Assistente com IA: cria o curso conversando; o criado entra na lista.
const iaAberto = ref(false)

/** "Abrir para editar" no assistente: fecha a gaveta e abre o cadastro do curso. */
function abrirCriado(curso: Curso) {
  iaAberto.value = false
  const atual = cursos.value.find(c => c.id === curso.id) ?? curso
  // Depois da gaveta fechar (ela solta a rolagem da página antes do modal travar de novo).
  nextTick(() => editar(atual))
}

const { apagar: apagarGrade } = useGradeCurso()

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
  // O PDF da grade do curso excluído sai do armazenamento.
  void apagarGrade(removendo.value.grade_url)
  cursos.value = cursos.value.filter(c => c.id !== removendo.value?.id)
  removendo.value = null
}

// Liga/desliga direto no cartão: matrículas e aparecer no site.
const trocando = ref<string | null>(null)
const erroTroca = ref('')
async function trocar(curso: Curso, campo: 'matricula_aberta' | 'oculto') {
  if (trocando.value) return
  trocando.value = `${curso.id}:${campo}`
  erroTroca.value = ''
  const { data, error } = await supabase.from('academy_cursos')
    .update({ [campo]: !curso[campo] })
    .eq('id', curso.id)
    .select('*')
    .single()
  trocando.value = null
  if (error || !data) {
    erroTroca.value = `Não foi possível alterar "${curso.nome}". Tente de novo.`
    return
  }
  aoSalvar(data as Curso)
}

const resumo = computed(() => ({
  total: cursos.value.length,
  noSite: cursos.value.filter(c => !c.oculto).length,
  naPre: cursos.value.filter(c => c.mostrar_na_pre_matricula).length
}))

// Copiar o link da matrícula de um curso.
const { copiar } = useCopiar()
const copiado = ref<string | null>(null)
let esperaCopia: ReturnType<typeof setTimeout> | undefined
async function copiarLink(curso: Curso) {
  if (!(await copiar(linkDaMatricula(curso)))) return
  copiado.value = curso.id
  clearTimeout(esperaCopia)
  esperaCopia = setTimeout(() => { copiado.value = null }, 2500)
}
onBeforeUnmount(() => clearTimeout(esperaCopia))

const BOTAO_ICONE = 'flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50'
/** "Criar com IA": mesmo tamanho do AppButton, com o destaque violeta/fúcsia da IA. */
const BOTAO_IA = 'inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-violet-500/30 bg-gradient-to-r from-violet-500/[0.08] to-fuchsia-500/[0.08] px-4 text-sm font-normal text-violet-800 transition-colors hover:border-violet-500/50 hover:from-violet-500/15 hover:to-fuchsia-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-violet-200'
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold">Cursos</h1>
        <p class="mt-1 text-sm text-muted-foreground">
          O que aparece nos links de pré-matrícula e de matrícula.
          <template v-if="!carregando && resumo.total">
            <span class="whitespace-nowrap">{{ resumo.total }} {{ resumo.total === 1 ? 'curso' : 'cursos' }}</span> ·
            <span class="whitespace-nowrap">{{ resumo.noSite }} no site</span> ·
            <span class="whitespace-nowrap">{{ resumo.naPre }} na pré-matrícula</span>
          </template>
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" :class="BOTAO_IA" @click="iaAberto = true">
          <i class="fa-regular fa-comment-dots text-[13px] text-violet-600 dark:text-violet-300" aria-hidden="true" /> Criar com IA
        </button>
        <AppButton variant="outline" class="bg-card/80" to="/painel/palestras?nova=1">
          <i class="fa-solid fa-microphone-lines text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" /> Nova palestra
        </AppButton>
        <AppButton @click="novo">
          <i class="fa-solid fa-plus text-xs" aria-hidden="true" /> Novo curso
        </AppButton>
      </div>
    </div>

    <p v-if="erro" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
      {{ erro }}
      <button type="button" class="ml-2 underline" @click="carregar">Tentar de novo</button>
    </p>

    <p v-if="erroTroca" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">{{ erroTroca }}</p>

    <div v-if="carregando" class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      <div v-for="n in 3" :key="n" class="h-44 rounded-xl bg-muted motion-safe:animate-pulse" />
    </div>

    <div v-else-if="!cursos.length && !erro" class="rounded-2xl border border-dashed border-border px-6 py-16 text-center">
      <i class="fa-solid fa-book-open text-2xl text-muted-foreground" aria-hidden="true" />
      <p class="mt-3 text-sm text-muted-foreground">Nenhum curso cadastrado. Sem cursos, a pré-matrícula pergunta direto qual curso a pessoa quer, e a matrícula fica fechada.</p>
      <div class="mt-5 flex flex-wrap justify-center gap-2">
        <button type="button" :class="BOTAO_IA" @click="iaAberto = true">
          <i class="fa-regular fa-comment-dots text-[13px] text-violet-600 dark:text-violet-300" aria-hidden="true" /> Criar com IA
        </button>
        <AppButton @click="novo">Cadastrar o primeiro curso</AppButton>
        <AppButton variant="outline" to="/painel/palestras?nova=1">
          <i class="fa-solid fa-microphone-lines text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" /> Nova palestra
        </AppButton>
      </div>
    </div>

    <div v-else class="grid items-stretch gap-3 md:grid-cols-2 xl:grid-cols-3">
      <article v-for="curso in cursos" :key="curso.id" class="cartao-curso flex flex-col" :class="{ fechado: !cursoNoSite(curso), 'opacity-75': curso.oculto }">
        <span class="faixa" aria-hidden="true" />
        <div class="relative flex-1 p-4 pt-5">
          <!-- Nome e ações -->
          <div class="flex items-start justify-between gap-2">
            <button type="button" class="min-w-0 text-left" @click="vendo = curso">
              <h2 class="truncate text-[15px] font-medium leading-snug hover:text-violet-700 dark:hover:text-violet-300">{{ curso.nome }}</h2>
              <p v-if="curso.subtitulo" class="mt-0.5 truncate text-xs text-muted-foreground">{{ curso.subtitulo }}</p>
            </button>
            <div class="-mr-1.5 -mt-1 flex shrink-0">
              <button type="button" :class="BOTAO_ICONE" aria-label="Visualizar curso" title="Visualizar" @click="vendo = curso">
                <i class="fa-regular fa-eye text-[13px]" aria-hidden="true" />
              </button>
              <button type="button" :class="BOTAO_ICONE" aria-label="Editar curso" title="Editar" @click="editar(curso)">
                <i class="fa-solid fa-pen text-xs" aria-hidden="true" />
              </button>
              <button type="button" :class="[BOTAO_ICONE, 'hover:!text-red-600 dark:hover:!text-red-300']" aria-label="Excluir curso" title="Excluir" @click="removendo = curso">
                <i class="fa-solid fa-trash text-xs" aria-hidden="true" />
              </button>
            </div>
          </div>

          <!-- Situação -->
          <div class="mt-3 flex flex-wrap gap-1.5 text-[11px]">
            <!-- Liga/desliga: matrículas (fechada = segue no site como "Matrículas encerradas") -->
            <button
              type="button"
              role="switch"
              :aria-checked="curso.matricula_aberta"
              :aria-label="`Matrículas abertas em ${curso.nome}`"
              :title="curso.matricula_aberta ? 'Clique para encerrar as matrículas (o curso continua no site)' : 'Clique para abrir as matrículas'"
              :disabled="trocando !== null"
              class="botao-situacao"
              :class="curso.matricula_aberta ? 'border-green-500/30 bg-green-500/10 text-green-700 dark:text-green-300' : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'"
              @click="trocar(curso, 'matricula_aberta')"
            >
              <i class="text-[10px]" :class="trocando === `${curso.id}:matricula_aberta` ? 'fa-solid fa-spinner motion-safe:animate-spin' : curso.matricula_aberta ? 'fa-solid fa-lock-open' : 'fa-solid fa-lock'" aria-hidden="true" />
              {{ curso.matricula_aberta ? 'Matrículas abertas' : 'Matrículas encerradas' }}
            </button>
            <!-- Liga/desliga: aparecer no site (oculto = some e o link não inscreve) -->
            <button
              type="button"
              role="switch"
              :aria-checked="!curso.oculto"
              :aria-label="`${curso.nome} visível no site`"
              :title="curso.oculto ? 'Clique para mostrar no site' : 'Clique para ocultar do site (ninguém se inscreve pelo link)'"
              :disabled="trocando !== null"
              class="botao-situacao"
              :class="curso.oculto ? 'border-border bg-muted text-muted-foreground' : 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300'"
              @click="trocar(curso, 'oculto')"
            >
              <i class="text-[10px]" :class="trocando === `${curso.id}:oculto` ? 'fa-solid fa-spinner motion-safe:animate-spin' : curso.oculto ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye'" aria-hidden="true" />
              {{ curso.oculto ? 'Oculto do site' : 'Visível no site' }}
            </button>
            <span v-if="curso.mostrar_na_pre_matricula" class="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-sky-700 dark:text-sky-300">
              Na pré-matrícula
            </span>
            <span
              v-if="vagasDoCurso(curso)"
              class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5"
              :class="vagasDoCurso(curso)!.lotada ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'border-violet-500/25 bg-violet-500/10 text-violet-700 dark:text-violet-300'"
            >
              <i class="fa-solid fa-user-group text-[9px]" aria-hidden="true" />
              {{ vagasDoCurso(curso)!.texto }}
            </span>
            <span v-if="pendenciaMatricula(curso)" class="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-amber-700 dark:text-amber-300">
              {{ pendenciaMatricula(curso) }}
            </span>
          </div>

          <!-- Valor e turma -->
          <div class="mt-3 flex items-baseline gap-2">
            <p class="text-lg font-medium tracking-tight tabular-nums">{{ curso.valor === null ? 'Sem valor' : formatarMoeda(curso.valor) }}</p>
            <p v-if="textoParcelas({ parcelas: curso.parcelas, parcelasMax: curso.parcelas_max, valor: curso.valor })" class="text-xs text-muted-foreground">
              até {{ textoParcelas({ parcelas: curso.parcelas, parcelasMax: curso.parcelas_max, valor: curso.valor }) }}
            </p>
          </div>
          <p class="mt-1 truncate text-xs text-muted-foreground" :title="resumoDaTurma(curso)">
            <i class="fa-regular fa-calendar mr-1.5" aria-hidden="true" />{{ resumoDaTurma(curso) || 'Sem detalhes da turma' }}
          </p>
        </div>

        <!-- Rodapé: link da matrícula e pagamento -->
        <div class="relative flex items-center justify-between gap-2 border-t border-border/80 bg-muted/30 px-4 py-2">
          <div class="flex items-center gap-1">
            <template v-if="cursoNoSite(curso)">
              <button
                type="button"
                class="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs transition-colors"
                :class="copiado === curso.id ? 'text-green-700 dark:text-green-300' : 'text-muted-foreground hover:bg-muted hover:text-foreground'"
                @click="copiarLink(curso)"
              >
                <i :class="copiado === curso.id ? 'fa-solid fa-check' : 'fa-regular fa-copy'" class="text-xs" aria-hidden="true" />
                {{ copiado === curso.id ? 'Copiado!' : 'Copiar link' }}
              </button>
              <a
                :href="`/matricula?curso=${curso.id}`"
                target="_blank"
                rel="noopener"
                :class="BOTAO_ICONE"
                aria-label="Abrir a matrícula deste curso"
                title="Abrir no site"
              >
                <i class="fa-solid fa-arrow-up-right-from-square text-xs" aria-hidden="true" />
              </a>
              <span class="sr-only" aria-live="polite">{{ copiado === curso.id ? 'Link da matrícula copiado' : '' }}</span>
            </template>
            <span v-else class="px-2 text-xs text-muted-foreground">{{ curso.oculto ? 'Oculto do site' : curso.matricula_aberta ? 'Matrícula incompleta' : 'Matrículas encerradas no site' }}</span>
          </div>
          <div class="flex items-center gap-2.5 text-xs">
            <span
              class="inline-flex items-center gap-1"
              :class="curso.grade_url ? 'text-rose-600 dark:text-rose-300' : 'text-muted-foreground/70'"
              :title="curso.grade_url ? 'Grade do curso (PDF) enviada' : 'Sem grade do curso (PDF)'"
            >
              <i class="fa-regular fa-file-pdf text-[11px]" aria-hidden="true" />
              <i :class="curso.grade_url ? 'fa-solid fa-check text-green-600 dark:text-green-400' : 'fa-solid fa-minus'" class="text-[10px]" aria-hidden="true" />
              <span class="sr-only">{{ curso.grade_url ? 'Grade do curso enviada' : 'Sem grade do curso' }}</span>
            </span>
            <span
              class="inline-flex items-center gap-1"
              :class="curso.link_pagamento ? 'text-muted-foreground' : 'text-muted-foreground/70'"
              :title="curso.link_pagamento ? 'Link reserva (InfinitePay) informado' : 'Sem link reserva (opcional)'"
            >
              <i class="fa-solid fa-link text-[11px]" aria-hidden="true" />
              <i :class="curso.link_pagamento ? 'fa-solid fa-check text-green-600 dark:text-green-400' : 'fa-solid fa-minus'" class="text-[10px]" aria-hidden="true" />
              <span class="sr-only">{{ curso.link_pagamento ? 'Link reserva informado' : 'Sem link reserva' }}</span>
            </span>
            <span
              class="inline-flex items-center gap-1"
              :class="curso.chave_pix ? 'text-teal-600 dark:text-teal-300' : 'text-muted-foreground/70'"
              :title="curso.chave_pix ? 'Chave Pix informada' : 'Sem chave Pix'"
            >
              <i class="fa-brands fa-pix text-[11px]" aria-hidden="true" />
              <i :class="curso.chave_pix ? 'fa-solid fa-check text-green-600 dark:text-green-400' : 'fa-solid fa-minus'" class="text-[10px]" aria-hidden="true" />
              <span class="sr-only">{{ curso.chave_pix ? 'Chave Pix informada' : 'Sem chave Pix' }}</span>
            </span>
          </div>
        </div>
      </article>
    </div>

    <PainelCursoModal v-model="modalAberto" :curso="editando" :professores="professores" @salvo="aoSalvar" />
    <PainelCursoVisualizar v-model="vendoAberto" :curso="vendo" @editar="editar" />
    <PainelCursosAssistente v-model="iaAberto" @criado="aoSalvar" @abrir="abrirCriado" />

    <AppModal v-model="removendoAberto" titulo="Excluir curso" :travado="excluindo">
      <div v-if="removendo" class="space-y-3 text-sm">
        <p>Excluir <strong class="font-medium">{{ removendo.nome }}</strong>?</p>
        <ul class="list-disc space-y-1 pl-5 text-muted-foreground">
          <li>O curso some dos links de pré-matrícula e de matrícula.</li>
          <li>As inscrições já feitas continuam no painel, com o nome e o valor do curso.</li>
          <li>Para só pausar, use "Matrículas encerradas" ou "Oculto do site" no cartão do curso.</li>
        </ul>
        <p v-if="erroExclusao" role="alert" class="text-red-600 dark:text-red-300">{{ erroExclusao }}</p>
      </div>
      <template #rodape>
        <AppButton variant="ghost" :disabled="excluindo" @click="removendo = null">Cancelar</AppButton>
        <AppButton variant="destructive" :loading="excluindo" @click="excluir">Excluir curso</AppButton>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
/* Cartão do curso: degradê bem sutil (violeta no canto de cima, fúcsia do
   outro lado), faixa colorida no topo e sombra embaixo. Sobe um pouco no
   hover. Curso fora do site: faixa cinza e sem a cor de fundo. */
.cartao-curso {
  position: relative;
  overflow: hidden;
  border-radius: 1rem;
  border: 1px solid hsl(var(--border));
  background-color: hsl(var(--card));
  background-image:
    radial-gradient(120% 90% at 0% 0%, rgb(139 92 246 / 0.07), transparent 55%),
    radial-gradient(90% 80% at 100% 100%, rgb(217 70 239 / 0.05), transparent 60%);
  box-shadow:
    0 1px 2px rgb(15 23 42 / 0.05),
    0 8px 16px -8px rgb(15 23 42 / 0.10),
    0 18px 36px -18px rgb(76 29 149 / 0.28);
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
}
.cartao-curso:hover {
  border-color: rgb(139 92 246 / 0.35);
  box-shadow:
    0 2px 4px rgb(15 23 42 / 0.06),
    0 12px 24px -10px rgb(15 23 42 / 0.14),
    0 26px 48px -20px rgb(76 29 149 / 0.38);
}
@media (prefers-reduced-motion: no-preference) {
  .cartao-curso:hover {
    transform: translateY(-2px);
  }
}
/* Liga/desliga do cartão (matrículas e site): etiqueta clicável. */
.botao-situacao {
  display: inline-flex;
  min-height: 1.75rem;
  cursor: pointer;
  align-items: center;
  gap: 0.375rem;
  border-radius: 9999px;
  border-width: 1px;
  padding: 0.125rem 0.625rem;
  transition: filter 0.15s ease, box-shadow 0.15s ease;
}
.botao-situacao:hover:not(:disabled) {
  filter: brightness(1.08);
  box-shadow: 0 0 0 3px rgb(139 92 246 / 0.14);
}
.botao-situacao:focus-visible {
  outline: 2px solid rgb(139 92 246 / 0.6);
  outline-offset: 1px;
}
.botao-situacao:disabled {
  cursor: default;
  opacity: 0.6;
}
.faixa {
  position: absolute;
  inset: 0 0 auto 0;
  height: 3px;
  background-image: linear-gradient(90deg, #7c3aed, #a855f7 50%, #d946ef);
}
.cartao-curso.fechado {
  background-image: none;
}
.cartao-curso.fechado .faixa {
  background-image: linear-gradient(90deg, rgb(148 163 184 / 0.6), rgb(148 163 184 / 0.25));
}

/* Escuro: a cor aparece um pouco mais e a sombra vira profundidade. */
:global(.dark) .cartao-curso {
  background-image:
    radial-gradient(120% 90% at 0% 0%, rgb(139 92 246 / 0.14), transparent 55%),
    radial-gradient(90% 80% at 100% 100%, rgb(217 70 239 / 0.08), transparent 60%);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.04),
    0 18px 36px -20px rgb(0 0 0 / 0.85);
}
:global(.dark) .cartao-curso:hover {
  border-color: rgb(167 139 250 / 0.35);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.05),
    0 22px 44px -18px rgb(0 0 0 / 0.9),
    0 0 0 1px rgb(139 92 246 / 0.12);
}
:global(.dark) .cartao-curso.fechado {
  background-image: none;
}
</style>
