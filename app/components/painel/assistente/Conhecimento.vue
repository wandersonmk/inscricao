<script setup lang="ts">
import type { CategoriaConhecimento, ConhecimentoAssistente } from '#shared/types/assistente'

/**
 * Aba "Conhecimento" do Assistente: o que ele sabe além dos cursos
 * cadastrados (que entram sozinhos). Busca, filtro por categoria, cartões com
 * liga/desliga, e criar/editar/apagar em modal.
 */
const emit = defineEmits<{
  /** Quantos itens ativos (o assistente usa só esses). */
  contagem: [ativos: number]
}>()

const supabase = useSupabase()

const CATEGORIAS: { valor: CategoriaConhecimento, rotulo: string, icone: string }[] = [
  { valor: 'cursos', rotulo: 'Cursos', icone: 'fa-book-open' },
  { valor: 'datas', rotulo: 'Datas', icone: 'fa-calendar-days' },
  { valor: 'local', rotulo: 'Local', icone: 'fa-location-dot' },
  { valor: 'valores', rotulo: 'Valores', icone: 'fa-tag' },
  { valor: 'pagamento', rotulo: 'Pagamento', icone: 'fa-credit-card' },
  { valor: 'duvidas', rotulo: 'Dúvidas', icone: 'fa-circle-question' },
  { valor: 'outros', rotulo: 'Outros', icone: 'fa-ellipsis' }
]
const CATEGORIA = Object.fromEntries(CATEGORIAS.map(c => [c.valor, c])) as Record<CategoriaConhecimento, (typeof CATEGORIAS)[number]>
const LIMITE = { titulo: 120, conteudo: 6000 }

const itens = ref<ConhecimentoAssistente[]>([])
const cursos = ref<{ id: string, nome: string }[]>([])
const carregando = ref(true)
const erro = ref('')

const nomeDoCurso = computed(() => new Map(cursos.value.map(c => [c.id, c.nome])))
const opcoesCurso = computed(() => cursos.value.map(c => ({ valor: c.id, rotulo: c.nome })))

function avisarContagem() {
  emit('contagem', itens.value.filter(i => i.ativo).length)
}

async function carregar() {
  carregando.value = true
  erro.value = ''
  const [k, c] = await Promise.all([
    supabase.from('academy_assistente_conhecimento').select('*').order('ordem').order('criado_em'),
    supabase.from('academy_cursos').select('id, nome').order('nome')
  ])
  carregando.value = false
  if (k.error) {
    erro.value = 'Não foi possível carregar o conhecimento do assistente.'
    return
  }
  itens.value = (k.data ?? []) as ConhecimentoAssistente[]
  cursos.value = (c.data ?? []) as { id: string, nome: string }[]
  avisarContagem()
}
onMounted(carregar)

// ---- Busca e filtro -------------------------------------------------------------
const busca = ref('')
const filtro = ref<CategoriaConhecimento | ''>('')

function semAcento(texto: string) {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR')
}

const quantos = computed(() => {
  const porCategoria = Object.fromEntries(CATEGORIAS.map(c => [c.valor, 0])) as Record<CategoriaConhecimento, number>
  for (const item of itens.value) porCategoria[item.categoria] = (porCategoria[item.categoria] ?? 0) + 1
  return { total: itens.value.length, ativos: itens.value.filter(i => i.ativo).length, porCategoria }
})

const posicao = (c: CategoriaConhecimento) => CATEGORIAS.findIndex(x => x.valor === c)

const visiveis = computed(() => {
  const termo = semAcento(busca.value.trim())
  return itens.value
    .filter(i => !filtro.value || i.categoria === filtro.value)
    .filter((i) => {
      if (!termo) return true
      const curso = i.curso_id ? nomeDoCurso.value.get(i.curso_id) ?? '' : ''
      return semAcento(`${i.titulo} ${i.conteudo} ${curso}`).includes(termo)
    })
    .sort((a, b) => posicao(a.categoria) - posicao(b.categoria) || a.ordem - b.ordem || a.criado_em.localeCompare(b.criado_em))
})

const temFiltro = computed(() => !!(busca.value.trim() || filtro.value))
function limparFiltros() {
  busca.value = ''
  filtro.value = ''
}

// ---- Ligar/desligar no cartão ---------------------------------------------------
const mudando = ref(new Set<string>())
const aviso = ref('')

async function alternar(item: ConhecimentoAssistente, ativo: boolean) {
  const antes = item.ativo
  const agora = new Date().toISOString()
  item.ativo = ativo
  mudando.value.add(item.id)
  aviso.value = ''
  const { error, count } = await supabase
    .from('academy_assistente_conhecimento')
    .update({ ativo, atualizado_em: agora }, { count: 'exact' })
    .eq('id', item.id)
  mudando.value.delete(item.id)
  if (error || !count) {
    item.ativo = antes
    aviso.value = 'Não foi possível mudar agora. Tente de novo.'
    return
  }
  item.atualizado_em = agora
  avisarContagem()
}

// ---- Criar e editar -----------------------------------------------------------------
interface Formulario {
  categoria: CategoriaConhecimento
  titulo: string
  conteudo: string
  curso_id: string
  ativo: boolean
}

const modalAberto = ref(false)
/** null: item novo. */
const editando = ref<ConhecimentoAssistente | null>(null)
const form = reactive<Formulario>({ categoria: 'duvidas', titulo: '', conteudo: '', curso_id: '', ativo: true })
const tentou = ref(false)
const salvando = ref(false)
const erroSalvar = ref('')

function abrir(item: ConhecimentoAssistente | null) {
  editando.value = item
  Object.assign(form, item
    ? { categoria: item.categoria, titulo: item.titulo, conteudo: item.conteudo, curso_id: item.curso_id ?? '', ativo: item.ativo }
    : { categoria: filtro.value || 'duvidas', titulo: '', conteudo: '', curso_id: '', ativo: true })
  tentou.value = false
  erroSalvar.value = ''
  modalAberto.value = true
  nextTick(() => document.getElementById('conhecimento-titulo')?.focus())
}

const erros = computed(() => {
  const titulo = form.titulo.trim()
  const conteudo = form.conteudo.trim()
  return {
    titulo: titulo.length < 2
      ? 'Escreva um título (pelo menos 2 letras).'
      : titulo.length > LIMITE.titulo ? `Use no máximo ${LIMITE.titulo} caracteres.` : undefined,
    conteudo: !conteudo
      ? 'Escreva o que o assistente precisa saber.'
      : conteudo.length > LIMITE.conteudo ? `Use no máximo ${LIMITE.conteudo.toLocaleString('pt-BR')} caracteres.` : undefined
  }
})

async function salvar() {
  tentou.value = true
  erroSalvar.value = ''
  if (erros.value.titulo || erros.value.conteudo) {
    nextTick(() => document.querySelector<HTMLElement>('#form-conhecimento [aria-invalid="true"]')?.focus())
    return
  }
  salvando.value = true
  const dados = {
    categoria: form.categoria,
    titulo: form.titulo.trim(),
    conteudo: form.conteudo.trim(),
    curso_id: form.curso_id || null,
    ativo: form.ativo,
    atualizado_em: new Date().toISOString()
  }
  const tabela = supabase.from('academy_assistente_conhecimento')
  const { data, error } = editando.value
    ? await tabela.update(dados).eq('id', editando.value.id).select('*').single()
    : await tabela.insert({ ...dados, ordem: Math.max(0, ...itens.value.map(i => i.ordem)) + 1 }).select('*').single()
  salvando.value = false

  if (error || !data) {
    erroSalvar.value = 'Não foi possível salvar. Tente de novo.'
    return
  }
  const salvo = data as ConhecimentoAssistente
  const i = itens.value.findIndex(x => x.id === salvo.id)
  if (i >= 0) itens.value.splice(i, 1, salvo)
  else itens.value.push(salvo)
  modalAberto.value = false
  avisarContagem()
}

// ---- Apagar -----------------------------------------------------------------------
const apagando = ref<ConhecimentoAssistente | null>(null)
const apagarAberto = computed({
  get: () => apagando.value !== null,
  set: (aberto) => { if (!aberto && !excluindo.value) apagando.value = null }
})
const excluindo = ref(false)
const erroApagar = ref('')

function pedirApagar(item: ConhecimentoAssistente) {
  erroApagar.value = ''
  apagando.value = item
}

async function apagar() {
  const item = apagando.value
  if (!item) return
  excluindo.value = true
  erroApagar.value = ''
  const { error, count } = await supabase.from('academy_assistente_conhecimento').delete({ count: 'exact' }).eq('id', item.id)
  excluindo.value = false
  if (error || !count) {
    erroApagar.value = 'Não foi possível apagar. Tente de novo.'
    return
  }
  itens.value = itens.value.filter(x => x.id !== item.id)
  apagando.value = null
  avisarContagem()
}

const BOTAO_ICONE = 'flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500'
</script>

<template>
  <div class="space-y-4">
    <!-- Resumo e novo item -->
    <div class="flex flex-wrap items-end justify-between gap-3">
      <p class="max-w-3xl text-sm text-muted-foreground">
        O que o assistente precisa saber além dos cursos cadastrados (que entram sozinhos, com valores, datas e vagas sempre atualizados).
        Ele usa só os itens <span class="text-foreground">ativos</span>.
      </p>
      <AppButton @click="abrir(null)">
        <i class="fa-solid fa-plus text-xs" aria-hidden="true" /> Nova informação
      </AppButton>
    </div>

    <!-- Busca e categorias -->
    <div class="cartao-painel flex flex-col gap-3 p-3 lg:flex-row lg:items-center">
      <div class="relative lg:w-80 lg:shrink-0">
        <i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" />
        <input
          v-model="busca"
          type="search"
          placeholder="Buscar no título, texto ou curso"
          aria-label="Buscar no conhecimento"
          class="h-10 w-full rounded-lg border border-border bg-secondary pl-9 pr-3 text-sm placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
        >
      </div>
      <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por categoria">
        <button
          type="button"
          class="chip"
          :class="!filtro ? 'chip-ativo' : 'chip-inativo'"
          :aria-pressed="!filtro"
          @click="filtro = ''"
        >
          Todas <span class="tabular-nums opacity-70">{{ quantos.total }}</span>
        </button>
        <button
          v-for="c in CATEGORIAS"
          :key="c.valor"
          type="button"
          class="chip"
          :class="filtro === c.valor ? 'chip-ativo' : 'chip-inativo'"
          :aria-pressed="filtro === c.valor"
          @click="filtro = filtro === c.valor ? '' : c.valor"
        >
          <i class="fa-solid text-[10px]" :class="c.icone" aria-hidden="true" />
          {{ c.rotulo }}
          <span class="tabular-nums opacity-70">{{ quantos.porCategoria[c.valor] }}</span>
        </button>
      </div>
      <p v-if="!carregando && quantos.total" class="text-xs text-muted-foreground lg:ml-auto lg:whitespace-nowrap">
        {{ quantos.ativos }} de {{ quantos.total }} {{ quantos.total === 1 ? 'ativo' : 'ativos' }}
      </p>
    </div>

    <p v-if="aviso" role="alert" class="rounded-xl bg-rose-500/10 px-4 py-2.5 text-sm text-rose-800 dark:text-rose-200">
      <i class="fa-solid fa-triangle-exclamation mr-1 text-xs" aria-hidden="true" /> {{ aviso }}
    </p>

    <!-- Carregando -->
    <div v-if="carregando" class="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
      <div v-for="n in 6" :key="n" class="h-48 rounded-2xl bg-muted motion-safe:animate-pulse" />
    </div>

    <!-- Erro -->
    <div v-else-if="erro" class="cartao-painel px-6 py-10 text-center">
      <p class="text-sm text-muted-foreground">{{ erro }}</p>
      <AppButton class="mt-4" variant="outline" @click="carregar">Tentar de novo</AppButton>
    </div>

    <!-- Vazio -->
    <div v-else-if="!itens.length" class="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-14 text-center">
      <span class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-violet-600 dark:text-violet-300">
        <i class="fa-solid fa-book text-lg" aria-hidden="true" />
      </span>
      <p class="mx-auto mt-4 max-w-md text-sm text-muted-foreground">
        Nada cadastrado ainda. Acrescente o que a equipe sempre responde: endereço e estacionamento, o que levar na aula, certificado, reposição de aula...
      </p>
      <AppButton class="mt-5" @click="abrir(null)">
        <i class="fa-solid fa-plus text-xs" aria-hidden="true" /> Adicionar a primeira informação
      </AppButton>
    </div>

    <!-- Nada com os filtros -->
    <div v-else-if="!visiveis.length" class="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-12 text-center">
      <p class="text-sm text-muted-foreground">Nada encontrado com esses filtros.</p>
      <AppButton class="mt-4" variant="outline" size="sm" @click="limparFiltros">
        <i class="fa-solid fa-xmark text-xs" aria-hidden="true" /> Limpar filtros
      </AppButton>
    </div>

    <!-- Cartões -->
    <div v-else class="grid items-stretch gap-3 md:grid-cols-2 2xl:grid-cols-3">
      <article
        v-for="item in visiveis"
        :key="item.id"
        class="cartao-painel flex flex-col p-4 transition-colors hover:border-violet-500/40"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px]">
            <span class="inline-flex items-center gap-1.5 rounded-full border border-violet-500/25 bg-violet-500/10 px-2 py-0.5 text-violet-700 dark:text-violet-200">
              <i class="fa-solid text-[9px]" :class="CATEGORIA[item.categoria]?.icone ?? 'fa-ellipsis'" aria-hidden="true" />
              {{ CATEGORIA[item.categoria]?.rotulo ?? item.categoria }}
            </span>
            <span
              v-if="item.curso_id && nomeDoCurso.get(item.curso_id)"
              class="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-border bg-muted/60 px-2 py-0.5 text-muted-foreground"
              :title="nomeDoCurso.get(item.curso_id)"
            >
              <i class="fa-solid fa-graduation-cap text-[9px]" aria-hidden="true" />
              <span class="truncate">{{ nomeDoCurso.get(item.curso_id) }}</span>
            </span>
          </div>
          <div class="-mr-1.5 -mt-1 flex shrink-0">
            <button type="button" :class="BOTAO_ICONE" :aria-label="`Editar “${item.titulo}”`" title="Editar" @click="abrir(item)">
              <i class="fa-solid fa-pen text-xs" aria-hidden="true" />
            </button>
            <button
              type="button"
              :class="[BOTAO_ICONE, 'hover:!bg-red-500/10 hover:!text-red-600 dark:hover:!text-red-400']"
              :aria-label="`Apagar “${item.titulo}”`"
              title="Apagar"
              @click="pedirApagar(item)"
            >
              <i class="fa-regular fa-trash-can text-xs" aria-hidden="true" />
            </button>
          </div>
        </div>

        <button
          type="button"
          class="mt-2.5 flex-1 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          :class="{ 'opacity-60': !item.ativo }"
          @click="abrir(item)"
        >
          <h3 class="text-[15px] font-medium leading-snug">{{ item.titulo }}</h3>
          <p class="mt-1.5 line-clamp-4 whitespace-pre-line break-words text-sm text-muted-foreground">{{ item.conteudo }}</p>
        </button>

        <div class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <PainelInterruptor
            :model-value="item.ativo"
            :rotulo="item.ativo ? 'Ativo' : 'Desativado'"
            :aria-label="`Usar “${item.titulo}” nas respostas`"
            :disabled="mudando.has(item.id)"
            @update:model-value="(v: boolean) => alternar(item, v)"
          />
          <span class="text-xs text-muted-foreground">Atualizado em {{ formatarDataHora(item.atualizado_em) }}</span>
        </div>
      </article>
    </div>

    <!-- Criar / editar -->
    <AppModal v-model="modalAberto" :titulo="editando ? 'Editar informação' : 'Nova informação'" largura="lg" :travado="salvando">
      <form id="form-conhecimento" class="space-y-4" novalidate @submit.prevent="salvar">
        <fieldset>
          <legend class="mb-1.5 text-sm text-muted-foreground">Categoria</legend>
          <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <label
              v-for="c in CATEGORIAS"
              :key="c.valor"
              class="flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-sm transition-colors focus-within:ring-2 focus-within:ring-violet-500"
              :class="form.categoria === c.valor
                ? 'border-violet-500 bg-violet-50 text-violet-800 dark:border-violet-400 dark:bg-violet-500/10 dark:text-violet-100'
                : 'border-border hover:bg-muted/60'"
            >
              <input v-model="form.categoria" type="radio" name="categoria-conhecimento" :value="c.valor" class="sr-only">
              <i class="fa-solid w-3.5 text-center text-[11px]" :class="[c.icone, form.categoria === c.valor ? 'text-violet-600 dark:text-violet-300' : 'text-muted-foreground']" aria-hidden="true" />
              {{ c.rotulo }}
            </label>
          </div>
        </fieldset>

        <AppInput
          id="conhecimento-titulo"
          v-model="form.titulo"
          label="Título"
          placeholder="Ex.: Tem estacionamento no local?"
          :maxlength="LIMITE.titulo"
          :erro="tentou ? erros.titulo : undefined"
        />

        <div>
          <AppSelect
            v-model="form.curso_id"
            label="Curso (opcional)"
            :opcoes="opcoesCurso"
            placeholder="Nenhum: vale para todos os cursos"
            permitir-vazio
          />
          <p class="mt-1.5 text-xs text-muted-foreground">Escolha um curso quando a informação for só dele.</p>
        </div>

        <div>
          <div class="mb-1.5 flex items-center justify-between gap-2">
            <label for="conhecimento-conteudo" class="text-sm text-muted-foreground">O que o assistente precisa saber</label>
            <span class="text-xs tabular-nums text-muted-foreground/80">{{ form.conteudo.length.toLocaleString('pt-BR') }}/{{ LIMITE.conteudo.toLocaleString('pt-BR') }}</span>
          </div>
          <textarea
            id="conhecimento-conteudo"
            v-model="form.conteudo"
            rows="9"
            :maxlength="LIMITE.conteudo"
            placeholder="Ex.: Sim. Há estacionamento gratuito na rua de trás, com entrada pela Rua X. Aos sábados costuma lotar, então chegue 15 minutos antes."
            class="min-h-[10rem] w-full resize-y rounded-lg border bg-secondary px-3 py-2.5 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2"
            :class="tentou && erros.conteudo ? 'border-destructive focus-visible:ring-destructive/50' : 'border-border focus-visible:ring-primary/50'"
            :aria-invalid="tentou && erros.conteudo ? true : undefined"
            :aria-describedby="tentou && erros.conteudo ? 'conhecimento-conteudo-erro' : 'conhecimento-conteudo-ajuda'"
          />
          <p v-if="tentou && erros.conteudo" id="conhecimento-conteudo-erro" class="mt-1.5 text-xs text-red-600 dark:text-red-400">{{ erros.conteudo }}</p>
          <p v-else id="conhecimento-conteudo-ajuda" class="mt-1.5 text-xs text-muted-foreground">
            Escreva como explicaria para alguém da equipe. Pode usar listas com “- ”. Valores, datas e vagas dos cursos vêm do cadastro de cursos e têm prioridade.
          </p>
        </div>

        <div class="flex items-center justify-between gap-3 rounded-xl bg-muted/50 px-3.5 py-3">
          <div class="min-w-0">
            <p class="text-sm">Usar nas respostas</p>
            <p class="text-xs text-muted-foreground">Desativado, fica guardado mas o assistente não usa.</p>
          </div>
          <PainelInterruptor v-model="form.ativo" :rotulo="form.ativo ? 'Ativo' : 'Desativado'" />
        </div>

        <p v-if="erroSalvar" role="alert" class="text-sm text-red-600 dark:text-red-300">{{ erroSalvar }}</p>
      </form>

      <template #rodape>
        <AppButton variant="ghost" :disabled="salvando" @click="modalAberto = false">Cancelar</AppButton>
        <AppButton type="submit" form="form-conhecimento" :loading="salvando">
          <i v-if="!salvando" class="fa-solid fa-check text-xs" aria-hidden="true" />
          {{ editando ? 'Salvar alterações' : 'Adicionar' }}
        </AppButton>
      </template>
    </AppModal>

    <!-- Apagar -->
    <AppModal v-model="apagarAberto" titulo="Apagar informação" largura="sm" :travado="excluindo">
      <div v-if="apagando" class="space-y-3 text-sm">
        <p>Apagar <strong class="font-medium">{{ apagando.titulo }}</strong>?</p>
        <p class="text-muted-foreground">O assistente deixa de usar esta informação. Não dá para desfazer; para só pausar, desative o item.</p>
        <p v-if="erroApagar" role="alert" class="text-red-600 dark:text-red-300">{{ erroApagar }}</p>
      </div>
      <template #rodape>
        <AppButton variant="ghost" :disabled="excluindo" @click="apagando = null">Cancelar</AppButton>
        <AppButton variant="destructive" :loading="excluindo" @click="apagar">
          <i v-if="!excluindo" class="fa-regular fa-trash-can" aria-hidden="true" /> Apagar
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.chip {
  @apply inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500;
}
.chip-ativo {
  @apply border-violet-500/40 bg-violet-500/10 text-violet-700;
}
.dark .chip-ativo {
  @apply text-violet-100;
}
.chip-inativo {
  @apply border-border text-muted-foreground hover:bg-muted hover:text-foreground;
}
</style>
