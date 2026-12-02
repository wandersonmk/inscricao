<script setup lang="ts">
import type { ConversaAssistente, MensagemAssistente } from '#shared/types/assistente'

/**
 * Aba "Conversas" do Assistente: o que os visitantes perguntaram no site.
 * Lista à esquerda (50 por vez) e a conversa aberta à direita, em balões.
 * Os testes do painel não ficam salvos, então não aparecem aqui.
 */
const emit = defineEmits<{ total: [total: number] }>()

const supabase = useSupabase()
const POR_PAGINA = 50
const COLUNAS = 'id, visitante, pagina, mensagens, perguntas, criado_em, atualizado_em'

const conversas = ref<ConversaAssistente[]>([])
const total = ref(0)
const carregando = ref(true)
const carregandoMais = ref(false)
const erro = ref('')
const selecionadaId = ref<string | null>(null)
const selecionada = computed(() => conversas.value.find(c => c.id === selecionadaId.value) ?? null)

function telaGrande() {
  return window.matchMedia('(min-width: 1024px)').matches
}

/** Só mensagens válidas (o jsonb pode ter qualquer coisa). */
function limparMensagens(lista: unknown): MensagemAssistente[] {
  if (!Array.isArray(lista)) return []
  return lista.filter((m): m is MensagemAssistente =>
    !!m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
}

let pedido = 0
async function carregar(mais = false) {
  const meu = ++pedido
  erro.value = ''
  if (mais) carregandoMais.value = true
  else carregando.value = true

  const inicio = mais ? conversas.value.length : 0
  const { data, error, count } = await supabase
    .from('academy_assistente_conversas')
    .select(COLUNAS, { count: 'exact' })
    .order('atualizado_em', { ascending: false })
    .range(inicio, inicio + POR_PAGINA - 1)
  if (meu !== pedido) return

  carregando.value = false
  carregandoMais.value = false
  if (error) {
    erro.value = 'Não foi possível carregar as conversas. Tente de novo.'
    return
  }
  const novas = ((data ?? []) as ConversaAssistente[]).map(c => ({ ...c, mensagens: limparMensagens(c.mensagens) }))
  if (mais) {
    // Pode ter chegado conversa nova entre uma página e outra: sem repetir.
    const ja = new Set(conversas.value.map(c => c.id))
    conversas.value = [...conversas.value, ...novas.filter(c => !ja.has(c.id))]
  } else {
    conversas.value = novas
    if (selecionadaId.value && !novas.some(c => c.id === selecionadaId.value)) selecionadaId.value = null
    if (!selecionadaId.value && telaGrande()) selecionadaId.value = novas[0]?.id ?? null
  }
  total.value = count ?? conversas.value.length
  emit('total', total.value)
}
onMounted(() => carregar())

// ---- Textos -----------------------------------------------------------------------
function primeiraPergunta(c: ConversaAssistente): string {
  return c.mensagens.find(m => m.role === 'user')?.content.trim() || 'Sem pergunta'
}

function nomeDaPagina(pagina: string | null): string {
  if (!pagina) return 'Página não informada'
  if (pagina === '/') return 'Página inicial'
  return pagina
}

/** "Hoje, 13:45", "Ontem, 09:10" ou "02/12/2026, 13:45". */
function quando(iso: string): string {
  const completo = formatarDataHora(iso)
  const [dia, hora] = completo.split(', ')
  if (!hora) return completo
  const diaDe = (data: Date) => formatarDataHora(data.toISOString()).split(', ')[0]
  if (dia === diaDe(new Date())) return `Hoje, ${hora}`
  if (dia === diaDe(new Date(Date.now() - 86_400_000))) return `Ontem, ${hora}`
  return completo
}

function textoPerguntas(n: number) {
  return n === 1 ? '1 pergunta' : `${n} perguntas`
}

// ---- Abrir ------------------------------------------------------------------------
const rolagem = ref<HTMLElement | null>(null)
const detalhe = ref<HTMLElement | null>(null)

function abrir(id: string) {
  selecionadaId.value = id
  nextTick(() => {
    if (rolagem.value) rolagem.value.scrollTop = 0
    if (!telaGrande()) detalhe.value?.scrollIntoView({ block: 'start' })
  })
}

// ---- Apagar -----------------------------------------------------------------------
const apagarAberto = ref(false)
const apagando = ref(false)
const erroApagar = ref('')

function pedirApagar() {
  erroApagar.value = ''
  apagarAberto.value = true
}

async function apagar() {
  const atual = selecionada.value
  if (!atual) return
  apagando.value = true
  erroApagar.value = ''
  const { error, count } = await supabase.from('academy_assistente_conversas').delete({ count: 'exact' }).eq('id', atual.id)
  apagando.value = false
  if (error || !count) {
    erroApagar.value = 'Não foi possível apagar. Tente de novo.'
    return
  }
  const posicao = conversas.value.findIndex(c => c.id === atual.id)
  conversas.value = conversas.value.filter(c => c.id !== atual.id)
  total.value = Math.max(0, total.value - 1)
  emit('total', total.value)
  apagarAberto.value = false
  // Computador: abre a próxima da lista. Celular: volta para a lista.
  selecionadaId.value = telaGrande()
    ? (conversas.value[posicao] ?? conversas.value[posicao - 1])?.id ?? null
    : null
}
</script>

<template>
  <div class="space-y-3">
    <p v-if="erro" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
      {{ erro }}
      <button type="button" class="ml-2 underline" @click="carregar()">Tentar de novo</button>
    </p>

    <!-- Vazio -->
    <div v-if="!carregando && !conversas.length && !erro" class="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
      <span class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-violet-600 dark:text-violet-300">
        <i class="fa-regular fa-comments text-lg" aria-hidden="true" />
      </span>
      <p class="mx-auto mt-4 max-w-md text-sm text-muted-foreground">
        Nenhuma conversa ainda. Quando alguém usar o “Tire suas dúvidas” no site, a conversa aparece aqui. Os testes do painel não ficam salvos.
      </p>
      <AppButton class="mt-4" variant="outline" size="sm" @click="carregar()">
        <i class="fa-solid fa-rotate-right text-xs" aria-hidden="true" /> Atualizar
      </AppButton>
    </div>

    <div v-else class="grid gap-4 lg:h-[calc(100dvh-15rem)] lg:min-h-[520px] lg:grid-cols-[380px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
      <!-- Lista -->
      <section
        class="cartao-painel min-h-0 flex-col overflow-hidden"
        :class="selecionada ? 'hidden lg:flex' : 'flex'"
        aria-label="Lista de conversas"
      >
        <header class="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
          <p class="text-sm">
            <template v-if="carregando">Carregando...</template>
            <template v-else>
              <span class="tabular-nums">{{ total }}</span> {{ total === 1 ? 'conversa' : 'conversas' }}
            </template>
          </p>
          <button
            type="button"
            class="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50"
            aria-label="Atualizar a lista"
            title="Atualizar"
            :disabled="carregando"
            @click="carregar()"
          >
            <i class="fa-solid fa-rotate-right text-xs" :class="{ 'motion-safe:animate-spin': carregando }" aria-hidden="true" />
          </button>
        </header>

        <div v-if="carregando" class="divide-y divide-border">
          <div v-for="n in 7" :key="n" class="space-y-2 px-4 py-3.5">
            <div class="h-3 w-4/5 rounded bg-muted motion-safe:animate-pulse" />
            <div class="h-3 w-1/2 rounded bg-muted motion-safe:animate-pulse" />
          </div>
        </div>

        <ul v-else class="min-h-0 flex-1 divide-y divide-border overflow-y-auto overscroll-contain">
          <li v-for="c in conversas" :key="c.id">
            <button
              type="button"
              class="relative block w-full px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500"
              :class="c.id === selecionadaId ? 'bg-violet-500/[0.08] dark:bg-violet-500/[0.12]' : 'hover:bg-muted/60'"
              :aria-current="c.id === selecionadaId ? 'true' : undefined"
              @click="abrir(c.id)"
            >
              <span v-if="c.id === selecionadaId" class="absolute inset-y-2 left-0 w-0.5 rounded-full bg-violet-600 dark:bg-violet-400" aria-hidden="true" />
              <p class="line-clamp-2 break-words text-sm" :class="c.id === selecionadaId ? 'text-violet-900 dark:text-violet-50' : 'text-foreground'">
                {{ primeiraPergunta(c) }}
              </p>
              <div class="mt-1.5 flex items-center gap-3 text-xs text-muted-foreground">
                <span class="inline-flex shrink-0 items-center gap-1">
                  <i class="fa-regular fa-comment text-[10px]" aria-hidden="true" />{{ textoPerguntas(c.perguntas) }}
                </span>
                <span class="inline-flex min-w-0 items-center gap-1" :title="nomeDaPagina(c.pagina)">
                  <i class="fa-regular fa-file-lines shrink-0 text-[10px]" aria-hidden="true" />
                  <span class="truncate">{{ nomeDaPagina(c.pagina) }}</span>
                </span>
                <span class="ml-auto shrink-0 whitespace-nowrap">{{ quando(c.atualizado_em) }}</span>
              </div>
            </button>
          </li>
          <li v-if="conversas.length < total" class="p-3">
            <AppButton variant="outline" size="sm" block :loading="carregandoMais" @click="carregar(true)">
              Carregar mais ({{ total - conversas.length }})
            </AppButton>
          </li>
        </ul>
      </section>

      <!-- Conversa aberta -->
      <section
        ref="detalhe"
        class="cartao-painel min-h-[420px] min-w-0 flex-col overflow-hidden lg:min-h-0"
        :class="selecionada ? 'flex' : 'hidden lg:flex'"
        aria-label="Conversa aberta"
      >
        <template v-if="selecionada">
          <header class="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
            <div class="min-w-0 flex-1">
              <button
                type="button"
                class="mb-2 inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground lg:hidden"
                @click="selecionadaId = null"
              >
                <i class="fa-solid fa-arrow-left text-xs" aria-hidden="true" /> Conversas
              </button>
              <h2 class="line-clamp-2 break-words text-[15px] font-medium">{{ primeiraPergunta(selecionada) }}</h2>
              <p class="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span class="inline-flex items-center gap-1.5"><i class="fa-regular fa-comment text-[10px]" aria-hidden="true" />{{ textoPerguntas(selecionada.perguntas) }}</span>
                <span class="inline-flex items-center gap-1.5"><i class="fa-regular fa-file-lines text-[10px]" aria-hidden="true" />{{ nomeDaPagina(selecionada.pagina) }}</span>
                <span class="inline-flex items-center gap-1.5"><i class="fa-regular fa-clock text-[10px]" aria-hidden="true" />Começou em {{ formatarDataHora(selecionada.criado_em) }}</span>
                <span v-if="selecionada.atualizado_em !== selecionada.criado_em" class="inline-flex items-center gap-1.5">
                  <i class="fa-solid fa-clock-rotate-left text-[10px]" aria-hidden="true" />Última mensagem: {{ quando(selecionada.atualizado_em) }}
                </span>
                <span class="inline-flex items-center gap-1.5" :title="`Código do visitante: ${selecionada.visitante}`">
                  <i class="fa-regular fa-user text-[10px]" aria-hidden="true" />Visitante {{ selecionada.visitante.slice(0, 8) }}
                </span>
              </p>
            </div>
            <AppButton variant="ghost" size="sm" class="!text-red-600 hover:!bg-red-500/10 dark:!text-red-400" @click="pedirApagar">
              <i class="fa-regular fa-trash-can text-xs" aria-hidden="true" /> Apagar
            </AppButton>
          </header>

          <div ref="rolagem" class="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-muted/20 px-4 py-5 sm:px-6">
            <p v-if="!selecionada.mensagens.length" class="py-10 text-center text-sm text-muted-foreground">Esta conversa não tem mensagens.</p>
            <template v-for="(m, i) in selecionada.mensagens" :key="i">
              <div v-if="m.role === 'user'" class="flex flex-col items-end">
                <span class="mb-1 mr-1 text-[11px] text-muted-foreground">Visitante</span>
                <div class="bolha bolha-pessoa whitespace-pre-wrap break-words">{{ m.content }}</div>
              </div>
              <div v-else class="flex items-end gap-2">
                <span class="mb-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-600 text-[11px] text-white" aria-hidden="true">
                  <i class="fa-solid fa-graduation-cap" />
                </span>
                <div class="min-w-0 max-w-[85%]">
                  <span class="mb-1 ml-1 block text-[11px] text-muted-foreground">Assistente</span>
                  <!-- eslint-disable-next-line vue/no-v-html -- texto escapado em htmlDoChat -->
                  <div class="bolha bolha-ia texto-chat break-words" v-html="htmlDoChat(m.content)" />
                </div>
              </div>
            </template>
          </div>
        </template>

        <div v-else class="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
          <span class="flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <i class="fa-regular fa-message text-lg" aria-hidden="true" />
          </span>
          <p class="mt-3 text-sm text-muted-foreground">{{ carregando ? 'Carregando...' : 'Escolha uma conversa na lista para ler.' }}</p>
        </div>
      </section>
    </div>

    <!-- Apagar -->
    <AppModal v-model="apagarAberto" titulo="Apagar conversa" largura="sm" :travado="apagando">
      <div v-if="selecionada" class="space-y-3 text-sm">
        <p>Apagar a conversa “<span class="break-words">{{ primeiraPergunta(selecionada) }}</span>” ({{ textoPerguntas(selecionada.perguntas) }})?</p>
        <p class="text-muted-foreground">Ela some do painel. Não dá para desfazer.</p>
        <p v-if="erroApagar" role="alert" class="text-red-600 dark:text-red-300">{{ erroApagar }}</p>
      </div>
      <template #rodape>
        <AppButton variant="ghost" :disabled="apagando" @click="apagarAberto = false">Cancelar</AppButton>
        <AppButton variant="destructive" :loading="apagando" @click="apagar">
          <i v-if="!apagando" class="fa-regular fa-trash-can" aria-hidden="true" /> Apagar
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
/* Balões iguais aos da janela do site (AssistenteConversa). */
.bolha {
  max-width: min(85%, 46rem);
  border-radius: 1.1rem;
  padding: 0.55rem 0.85rem;
  font-size: 0.9375rem;
  line-height: 1.45;
}
.bolha-ia {
  max-width: min(100%, 46rem);
  border-bottom-left-radius: 0.35rem;
  background: hsl(var(--muted));
  color: hsl(var(--foreground));
}
.bolha-pessoa {
  border-bottom-right-radius: 0.35rem;
  background: rgb(124 58 237);
  color: white;
}
.texto-chat :deep(p + p),
.texto-chat :deep(p + ul),
.texto-chat :deep(ul + p) {
  margin-top: 0.5rem;
}
.texto-chat :deep(ul) {
  list-style: disc;
  padding-left: 1.1rem;
}
.texto-chat :deep(li + li) {
  margin-top: 0.15rem;
}
.texto-chat :deep(a) {
  color: rgb(109 40 217);
  text-decoration: underline;
  text-underline-offset: 2px;
  word-break: break-word;
}
:global(.dark) .texto-chat :deep(a) {
  color: rgb(196 181 253);
}
.texto-chat :deep(strong) {
  font-weight: 600;
}
</style>
