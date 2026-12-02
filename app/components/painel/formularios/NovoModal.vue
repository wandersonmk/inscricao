<script setup lang="ts">
// "Novo formulário" (<PainelFormulariosNovoModal v-model :inicio />): em branco
// (nome + WhatsApp, para editar depois) ou "Criar com IA" (pedido em texto ->
// prévia -> salvar). Depois de criar, abre a página do formulário.
interface GeradoIA {
  nome: string
  titulo: string
  descricao: string | null
  campos: CampoFormulario[]
  aparencia: AparenciaFormulario
  explicacao: string
}
type Etapa = 'escolha' | 'branco' | 'ia' | 'previa'

const aberto = defineModel<boolean>({ default: false })
const props = withDefaults(defineProps<{ inicio?: 'escolha' | 'branco' | 'ia' }>(), { inicio: 'escolha' })

const supabase = useSupabase()
const { enviar } = useApiPainel()

const etapa = ref<Etapa>('escolha')
const nome = ref('')
const pedido = ref('')
const gerado = ref<GeradoIA | null>(null)
const gerando = ref(false)
const salvando = ref(false)
const erro = ref('')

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
  erro.value = ''
})

const largura = computed(() => (etapa.value === 'previa' ? 'xl' : 'lg'))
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
  try {
    gerado.value = await enviar<GeradoIA>('/api/ia/formulario', { pedido: texto })
    etapa.value = 'previa'
  } catch (e) {
    erro.value = mensagemDoErro(e, 'A IA não conseguiu montar agora. Tente de novo.')
  } finally {
    gerando.value = false
  }
}

function voltar() {
  erro.value = ''
  etapa.value = etapa.value === 'previa' ? 'ia' : 'escolha'
}
</script>

<template>
  <AppModal v-model="aberto" :titulo="titulo" :largura="largura" :travado="travado">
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
      <p v-if="gerando" class="flex items-center gap-2 rounded-lg bg-violet-500/10 px-3 py-2 text-sm text-violet-800 dark:text-violet-200" role="status">
        <i class="fa-solid fa-wand-magic-sparkles motion-safe:animate-pulse" aria-hidden="true" />
        A IA está montando o formulário. Leva alguns segundos...
      </p>
      <p v-if="erro" class="text-sm text-rose-600 dark:text-rose-400" role="alert">{{ erro }}</p>
    </form>

    <!-- Prévia do que a IA montou -->
    <div v-else-if="etapa === 'previa' && gerado" class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div class="min-w-0 space-y-4">
        <p v-if="gerado.explicacao" class="flex items-start gap-2 rounded-lg bg-violet-500/10 px-3 py-2.5 text-sm text-violet-900 dark:text-violet-100">
          <i class="fa-solid fa-wand-magic-sparkles mt-0.5 text-xs" aria-hidden="true" />
          <span>{{ gerado.explicacao }}</span>
        </p>
        <dl class="grid gap-2 text-sm">
          <div class="rounded-lg bg-muted/50 px-3 py-2">
            <dt class="text-xs text-muted-foreground">Nome (só a equipe vê)</dt>
            <dd class="mt-0.5">{{ gerado.nome }}</dd>
          </div>
          <div class="rounded-lg bg-muted/50 px-3 py-2">
            <dt class="text-xs text-muted-foreground">Título</dt>
            <dd class="mt-0.5">{{ gerado.titulo }}</dd>
          </div>
        </dl>
        <div>
          <p class="text-xs text-muted-foreground">{{ gerado.campos.length }} {{ gerado.campos.length === 1 ? 'pergunta' : 'perguntas' }}</p>
          <ol class="mt-2 divide-y divide-border rounded-lg border border-border">
            <li v-for="(c, i) in gerado.campos" :key="c.id" class="flex items-center gap-3 px-3 py-2 text-sm">
              <span class="w-5 shrink-0 text-xs tabular-nums text-muted-foreground">{{ i + 1 }}</span>
              <PainelFormulariosIconeTipo :tipo="c.tipo" class="w-4 shrink-0 text-center text-[12px] text-violet-600 dark:text-violet-300" />
              <span class="min-w-0 flex-1 truncate">{{ c.rotulo }}</span>
              <span class="shrink-0 text-xs text-muted-foreground">{{ TIPOS_CAMPO[c.tipo].rotulo }}{{ c.obrigatorio ? ' · obrigatório' : '' }}</span>
            </li>
          </ol>
        </div>
        <p class="text-xs text-muted-foreground">Ao salvar, o formulário abre no editor para você ajustar o que quiser antes de divulgar.</p>
        <p v-if="erro" class="text-sm text-rose-600 dark:text-rose-400" role="alert">{{ erro }}</p>
      </div>
      <PainelFormulariosPrevia :formulario="gerado" />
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
        <AppButton :loading="salvando" :disabled="gerando" @click="criar(gerado)">
          <i v-if="!salvando" class="fa-solid fa-check text-xs" aria-hidden="true" />
          Salvar e abrir
        </AppButton>
      </template>
    </template>
  </AppModal>
</template>
