<script setup lang="ts">
import { errosDoRascunho, paraRascunho, previaDoRascunho, rascunhoParaBanco, rascunhoVazio } from './EditorTextos.vue'
import type { CampoRascunho, ErrosRascunho, Rascunho } from './EditorTextos.vue'

// "Novo formulário" (<PainelFormulariosNovoModal v-model :inicio />): em branco
// (nome + WhatsApp, para editar depois) ou "Criar com IA" (pedido em texto ->
// conferir em abas, já podendo mexer nas perguntas, textos e tela final, com a
// prévia ao lado -> salvar). Depois de criar, abre a página do formulário.
interface GeradoIA {
  nome: string
  titulo: string
  descricao: string | null
  campos: CampoFormulario[]
  aparencia: AparenciaFormulario
  explicacao: string
}
type Etapa = 'escolha' | 'branco' | 'ia' | 'previa'
type Aba = 'perguntas' | 'textos' | 'final'

const ABAS: { valor: Aba, titulo: string, icone: string, campos: CampoRascunho[] }[] = [
  { valor: 'perguntas', titulo: 'Perguntas', icone: 'fa-list-check', campos: ['campos'] },
  { valor: 'textos', titulo: 'Textos e aparência', icone: 'fa-palette', campos: ['nome', 'titulo', 'descricao', 'botao'] },
  { valor: 'final', titulo: 'Tela final', icone: 'fa-circle-check', campos: ['whatsapp', 'redirecionar'] }
]

const aberto = defineModel<boolean>({ default: false })
const props = withDefaults(defineProps<{ inicio?: 'escolha' | 'branco' | 'ia' }>(), { inicio: 'escolha' })

const supabase = useSupabase()
const { enviar } = useApiPainel()

const etapa = ref<Etapa>('escolha')
const nome = ref('')
const pedido = ref('')
const gerado = ref<GeradoIA | null>(null)
/** O que a IA montou, já com as mudanças feitas aqui. */
const rascunho = ref<Rascunho>(rascunhoVazio())
const aba = ref<Aba>('perguntas')
const tentouSalvar = ref(false)
const idAbas = useId()
const gerando = ref(false)
const salvando = ref(false)
const erro = ref('')
/** Barra com porcentagem enquanto a IA monta (enche de uma vez ao terminar). */
const { porcentagem: progressoIA, ativo: progressoAtivo, iniciar: iniciarProgresso, concluir: concluirProgresso, cancelar: cancelarProgresso } = useProgressoIA()

const EXEMPLOS = [
  'Captar interessados no curso de criação de aplicativos com IA: nome, WhatsApp, cidade, nível de experiência e melhor período para as aulas.',
  'Lista de espera para a próxima turma: nome, WhatsApp, curso de interesse e quando pretende começar.',
  'Pesquisa rápida com quem visitou o estande no evento: nome, WhatsApp, o que mais chamou atenção e nota de 0 a 10 de interesse.'
]

watch(aberto, (agora) => {
  if (!agora) return
  etapa.value = props.inicio
  nome.value = ''
  pedido.value = ''
  gerado.value = null
  rascunho.value = rascunhoVazio()
  erro.value = ''
})

const largura = computed(() => (etapa.value === 'previa' ? '3xl' : 'lg'))
const travado = computed(() => gerando.value || salvando.value)
const titulo = computed(() => ({
  escolha: 'Novo formulário',
  branco: 'Formulário em branco',
  ia: 'Criar com IA',
  previa: 'Confira o que a IA montou'
}[etapa.value]))

async function criar(dados: { nome: string, titulo: string, descricao: string | null, campos: CampoFormulario[], aparencia: AparenciaFormulario }) {
  salvando.value = true
  erro.value = ''
  const linha = {
    nome: dados.nome.trim().slice(0, 120),
    titulo: dados.titulo.trim().slice(0, 160),
    descricao: dados.descricao?.trim().slice(0, 1000) || null,
    campos: normalizarCampos(dados.campos),
    aparencia: normalizarAparencia(dados.aparencia)
  }
  // O código do link é sorteado pelo banco; se repetir um que já existe, tenta de novo.
  let resultado = await supabase.from('academy_formularios').insert(linha).select('id').single()
  for (let tentativa = 1; resultado.error?.code === '23505' && tentativa < 3; tentativa++) {
    resultado = await supabase.from('academy_formularios').insert(linha).select('id').single()
  }
  const { data, error } = resultado
  if (error || !data) {
    salvando.value = false
    erro.value = 'Não foi possível criar o formulário. Tente de novo.'
    return
  }
  // O modal fecha com a troca de página.
  await navigateTo(`/painel/formularios/${(data as { id: string }).id}`)
  salvando.value = false
  aberto.value = false
}

async function criarEmBranco() {
  const n = nome.value.trim()
  if (n.length < 2) {
    erro.value = 'Dê um nome ao formulário (pelo menos 2 letras).'
    return
  }
  await criar({
    nome: n,
    titulo: n,
    descricao: null,
    campos: [
      { id: 'nome', tipo: 'nome', rotulo: 'Seu nome', obrigatorio: true },
      { id: 'whatsapp', tipo: 'whatsapp', rotulo: 'Seu WhatsApp', ajuda: 'Com DDD. É por ele que vamos falar com você.', obrigatorio: true }
    ],
    aparencia: {}
  })
}

async function gerar() {
  const texto = pedido.value.trim()
  if (texto.length < 3) {
    erro.value = 'Escreva o que você quer no formulário.'
    return
  }
  gerando.value = true
  erro.value = ''
  iniciarProgresso()
  try {
    const novo = await enviar<GeradoIA>('/api/ia/formulario', { pedido: texto })
    // A barra enche até 100% e só então abre a conferência.
    await concluirProgresso()
    gerado.value = novo
    rascunho.value = paraRascunho(novo)
    aba.value = 'perguntas'
    tentouSalvar.value = false
    etapa.value = 'previa'
  } catch (e) {
    cancelarProgresso()
    erro.value = mensagemDoErro(e, 'A IA não conseguiu montar agora. Tente de novo.')
  } finally {
    gerando.value = false
  }
}

function voltar() {
  erro.value = ''
  etapa.value = etapa.value === 'previa' ? 'ia' : 'escolha'
}

// ---- Conferir antes de salvar -------------------------------------------------------
const errosRascunho = computed(() => errosDoRascunho(rascunho.value))
/** "Falta preencher" só depois de tentar salvar; formato errado, na hora. */
const errosVisiveis = computed<ErrosRascunho>(() => {
  const saida: ErrosRascunho = {}
  for (const [campo, texto] of Object.entries(errosRascunho.value) as [CampoRascunho, string][]) {
    if (tentouSalvar.value || !['nome', 'titulo', 'campos'].includes(campo)) saida[campo] = texto
  }
  return saida
})
const previa = computed(() => previaDoRascunho(rascunho.value))

function abaTemErro(a: (typeof ABAS)[number]) {
  return a.campos.some(c => errosVisiveis.value[c])
}

function teclarAba(evento: KeyboardEvent) {
  if (evento.key !== 'ArrowRight' && evento.key !== 'ArrowLeft') return
  evento.preventDefault()
  const i = ABAS.findIndex(a => a.valor === aba.value)
  const proxima = ABAS[(i + (evento.key === 'ArrowRight' ? 1 : ABAS.length - 1)) % ABAS.length]!
  aba.value = proxima.valor
  nextTick(() => document.getElementById(`${idAbas}-aba-${proxima.valor}`)?.focus())
}

async function salvarRascunho() {
  tentouSalvar.value = true
  erro.value = ''
  const primeiro = ABAS.find(a => a.campos.some(c => errosRascunho.value[c]))
  if (primeiro) {
    // Leva para a aba do problema.
    aba.value = primeiro.valor
    erro.value = 'Confira o que está marcado antes de salvar.'
    return
  }
  await criar(rascunhoParaBanco(rascunho.value))
}
</script>

<template>
  <AppModal v-model="aberto" :titulo="titulo" :largura="largura" :altura-fixa="etapa === 'previa'" :travado="travado">
    <template v-if="etapa === 'previa' && gerado" #abas>
      <div role="tablist" aria-label="Partes do formulário" class="-mb-px flex gap-1 overflow-x-auto" @keydown="teclarAba">
        <button
          v-for="a in ABAS"
          :id="`${idAbas}-aba-${a.valor}`"
          :key="a.valor"
          type="button"
          role="tab"
          :aria-selected="aba === a.valor"
          :aria-controls="`${idAbas}-painel-${a.valor}`"
          :tabindex="aba === a.valor ? 0 : -1"
          class="relative inline-flex h-11 shrink-0 items-center gap-2 border-b-2 px-3.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500"
          :class="aba === a.valor
            ? 'border-violet-500 text-foreground'
            : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'"
          @click="aba = a.valor"
        >
          <i class="fa-solid text-[13px]" :class="[a.icone, aba === a.valor ? 'text-violet-600 dark:text-violet-300' : '']" aria-hidden="true" />
          {{ a.titulo }}
          <span v-if="a.valor === 'perguntas'" class="rounded-full bg-muted px-1.5 text-[11px] tabular-nums text-muted-foreground">{{ rascunho.campos.length }}</span>
          <span v-if="abaTemErro(a)" class="h-1.5 w-1.5 rounded-full bg-red-500" aria-hidden="true" />
          <span v-if="abaTemErro(a)" class="sr-only">(tem campo para corrigir)</span>
        </button>
      </div>
    </template>

    <!-- Escolha -->
    <div v-if="etapa === 'escolha'" class="grid gap-3 sm:grid-cols-2">
      <button
        type="button"
        class="group flex flex-col items-start gap-3 rounded-2xl border border-border p-4 text-left transition-colors hover:border-violet-500/40 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
        @click="etapa = 'branco'"
      >
        <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground group-hover:text-violet-600 dark:group-hover:text-violet-300">
          <i class="fa-regular fa-file text-base" aria-hidden="true" />
        </span>
        <span>
          <span class="block text-sm font-medium">Em branco</span>
          <span class="mt-1 block text-xs text-muted-foreground">Começa com nome e WhatsApp. Você monta o resto no editor.</span>
        </span>
      </button>
      <button
        type="button"
        class="group flex flex-col items-start gap-3 rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-500/[0.07] to-fuchsia-500/[0.05] p-4 text-left transition-colors hover:border-violet-500/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
        @click="etapa = 'ia'"
      >
        <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white shadow-[0_6px_14px_-8px_rgb(124_58_237/0.9)]">
          <i class="fa-solid fa-wand-magic-sparkles text-base" aria-hidden="true" />
        </span>
        <span>
          <span class="block text-sm font-medium">Criar com IA</span>
          <span class="mt-1 block text-xs text-muted-foreground">Diga o objetivo em texto. A IA monta as perguntas, você confere e salva.</span>
        </span>
      </button>
    </div>

    <!-- Em branco -->
    <form v-else-if="etapa === 'branco'" id="novo-branco" class="space-y-3" @submit.prevent="criarEmBranco">
      <AppInput v-model="nome" label="Nome do formulário" placeholder="Ex.: Interessados em IA - Instagram" :maxlength="120" :erro="erro || undefined" />
      <p class="text-xs text-muted-foreground">O nome também vira o título que a pessoa vê. Dá para mudar tudo depois.</p>
    </form>

    <!-- Pedido para a IA -->
    <form v-else-if="etapa === 'ia'" id="novo-ia" class="space-y-3" @submit.prevent="gerar">
      <label for="pedido-ia" class="block text-sm text-muted-foreground">O que o formulário precisa descobrir?</label>
      <textarea
        id="pedido-ia"
        v-model="pedido"
        rows="5"
        maxlength="2000"
        :disabled="gerando"
        placeholder="Ex.: Captar interessados no curso de IA vindos do Instagram. Quero saber a cidade, o nível de experiência e quando pretendem começar."
        class="w-full resize-y rounded-lg border border-border bg-secondary px-3 py-2.5 text-sm leading-relaxed placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:opacity-60"
        :aria-invalid="erro ? true : undefined"
        @keydown.ctrl.enter.prevent="gerar"
        @keydown.meta.enter.prevent="gerar"
      />
      <div>
        <p class="text-xs text-muted-foreground">Ideias (toque para usar):</p>
        <ul class="mt-2 grid gap-1.5">
          <li v-for="ex in EXEMPLOS" :key="ex">
            <button
              type="button"
              class="w-full rounded-lg border border-dashed border-border px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:border-violet-500/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-60"
              :disabled="gerando"
              @click="pedido = ex"
            >
              {{ ex }}
            </button>
          </li>
        </ul>
      </div>
      <PainelProgressoIA v-if="progressoAtivo" :porcentagem="progressoIA" />
      <p v-if="erro" class="text-sm text-rose-600 dark:text-rose-400" role="alert">{{ erro }}</p>
    </form>

    <!-- Conferir o que a IA montou: abas à esquerda, prévia ao vivo à direita -->
    <div v-else-if="etapa === 'previa' && gerado" class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_460px]">
      <div class="min-w-0 space-y-4">
        <!-- "Gerar de novo": a mesma barra, no alto -->
        <PainelProgressoIA v-if="progressoAtivo" :porcentagem="progressoIA" />
        <p v-else-if="gerado.explicacao" class="flex items-start gap-2 rounded-lg bg-violet-500/10 px-3 py-2.5 text-sm text-violet-900 dark:text-violet-100">
          <i class="fa-solid fa-wand-magic-sparkles mt-0.5 text-xs" aria-hidden="true" />
          <span>{{ gerado.explicacao }}</span>
        </p>

        <!-- Perguntas -->
        <div
          v-show="aba === 'perguntas'"
          :id="`${idAbas}-painel-perguntas`"
          role="tabpanel"
          :aria-labelledby="`${idAbas}-aba-perguntas`"
          class="space-y-3"
        >
          <p class="text-xs text-muted-foreground">
            {{ rascunho.campos.length }} {{ rascunho.campos.length === 1 ? 'pergunta' : 'perguntas' }}. Toque numa para editar; arraste pela alça para mudar a ordem.
          </p>
          <p v-if="errosVisiveis.campos" class="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-red-600 dark:text-red-300" role="alert">{{ errosVisiveis.campos }}</p>
          <PainelFormulariosConstrutor v-model="rascunho.campos" />
        </div>

        <!-- Textos e aparência -->
        <div
          v-show="aba === 'textos'"
          :id="`${idAbas}-painel-textos`"
          role="tabpanel"
          :aria-labelledby="`${idAbas}-aba-textos`"
          class="space-y-6"
        >
          <section class="space-y-3.5">
            <PainelSecaoTitulo icone="fa-circle-info" titulo="Textos" texto="O nome é só para a equipe; o título e a descrição a pessoa vê." />
            <PainelFormulariosEditorTextos v-model="rascunho" :erros="errosVisiveis" />
          </section>
          <section class="space-y-3.5">
            <PainelSecaoTitulo icone="fa-palette" titulo="Aparência" texto="Uma cor ou degradê de duas cores, e o texto do botão de envio." />
            <PainelFormulariosEditorAparencia v-model="rascunho" :erros="errosVisiveis" />
          </section>
        </div>

        <!-- Tela final -->
        <div
          v-show="aba === 'final'"
          :id="`${idAbas}-painel-final`"
          role="tabpanel"
          :aria-labelledby="`${idAbas}-aba-final`"
          class="space-y-3.5"
        >
          <PainelSecaoTitulo icone="fa-circle-check" titulo="Depois de enviar" texto="Mensagem da tela final, WhatsApp e para onde levar a pessoa." />
          <PainelFormulariosEditorFinal v-model="rascunho" :erros="errosVisiveis" />
        </div>

        <p class="text-xs text-muted-foreground">Ao salvar, o formulário abre no editor, onde dá para ajustar o resto e pegar o link.</p>
        <p v-if="erro" class="text-sm text-rose-600 dark:text-rose-400" role="alert">{{ erro }}</p>
      </div>

      <aside class="min-w-0 lg:sticky lg:top-0 lg:self-start" aria-label="Prévia do formulário">
        <!-- Altura fixa (a do modal menos título, abas e botões): trocar entre
             "Uma por vez" e "Todas" não muda o tamanho; o excesso rola aqui dentro. -->
        <PainelFormulariosPrevia :formulario="previa" rolagem classe-rolagem="h-[calc(min(calc(100dvh_-_2rem),60rem)_-_17rem)] min-h-[22rem]" />
      </aside>
    </div>

    <template v-if="etapa !== 'escolha'" #rodape>
      <AppButton variant="ghost" :disabled="travado" @click="voltar">
        <i class="fa-solid fa-arrow-left text-xs" aria-hidden="true" />
        {{ etapa === 'previa' ? 'Mudar o pedido' : 'Voltar' }}
      </AppButton>
      <AppButton v-if="etapa === 'branco'" type="submit" form="novo-branco" :loading="salvando">Criar e abrir</AppButton>
      <AppButton v-else-if="etapa === 'ia'" type="submit" form="novo-ia" :loading="gerando">
        <i v-if="!gerando" class="fa-solid fa-wand-magic-sparkles text-xs" aria-hidden="true" />
        Gerar formulário
      </AppButton>
      <template v-else-if="etapa === 'previa' && gerado">
        <AppButton variant="outline" :disabled="travado" :loading="gerando" @click="gerar">
          <i v-if="!gerando" class="fa-solid fa-rotate text-xs" aria-hidden="true" />
          Gerar de novo
        </AppButton>
        <AppButton :loading="salvando" :disabled="gerando" @click="salvarRascunho">
          <i v-if="!salvando" class="fa-solid fa-check text-xs" aria-hidden="true" />
          Salvar e abrir
        </AppButton>
      </template>
    </template>
  </AppModal>
</template>
