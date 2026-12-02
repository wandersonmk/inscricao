<script setup lang="ts">
import type { ConfigAssistente } from '#shared/types/assistente'
import AssistenteGeral from '~/components/painel/assistente/Geral.vue'
import AssistenteConhecimento from '~/components/painel/assistente/Conhecimento.vue'
import AssistenteTestar from '~/components/painel/assistente/Testar.vue'
import AssistenteConversas from '~/components/painel/assistente/Conversas.vue'

definePageMeta({ layout: 'painel', middleware: 'equipe' })
useHead({ title: 'Assistente' })

const supabase = useSupabase()
const rota = useRoute()
const router = useRouter()

// ---- Abas (a aba aberta fica no endereço: ?aba=conhecimento) ---------------------
type Aba = 'geral' | 'conhecimento' | 'testar' | 'conversas'
const ABAS: { valor: Aba, titulo: string, icone: string }[] = [
  { valor: 'geral', titulo: 'Geral', icone: 'fa-sliders' },
  { valor: 'conhecimento', titulo: 'Conhecimento', icone: 'fa-book' },
  { valor: 'testar', titulo: 'Testar', icone: 'fa-flask' },
  { valor: 'conversas', titulo: 'Conversas', icone: 'fa-comments' }
]

function abaDaUrl(): Aba {
  const valor = rota.query.aba
  return ABAS.find(a => a.valor === valor)?.valor ?? 'geral'
}

const aba = ref<Aba>(abaDaUrl())
/** Abas já abertas ficam montadas (escondidas): não perdem o que foi digitado nem recarregam. */
const abertas = ref(new Set<Aba>([aba.value]))

watch(aba, (nova) => {
  abertas.value.add(nova)
  if (abaDaUrl() !== nova) void router.replace({ query: { ...rota.query, aba: nova === 'geral' ? undefined : nova } })
})
watch(() => rota.query.aba, () => { aba.value = abaDaUrl() })

// ---- Configuração e Claude ----------------------------------------------------------
const COLUNAS = 'ativo, nome, saudacao, instrucoes, sugestoes, whatsapp, atualizado_em'

const config = ref<ConfigAssistente | null>(null)
const claude = ref<{ ativo: boolean, ok: boolean | null } | null>(null)
/** false: não deu para ler a integração (aí não avisa nada, para não alarmar à toa). */
const claudeLido = ref(false)
const itensAtivos = ref<number | null>(null)
const totalConversas = ref<number | null>(null)
const carregando = ref(true)
const erro = ref('')

function lerConfig(linha: ConfigAssistente): ConfigAssistente {
  return {
    ...linha,
    instrucoes: linha.instrucoes ?? '',
    sugestoes: Array.isArray(linha.sugestoes) ? linha.sugestoes.filter((s): s is string => typeof s === 'string') : []
  }
}

async function carregar() {
  carregando.value = true
  erro.value = ''
  const [a, c, k, v] = await Promise.all([
    supabase.from('academy_assistente').select(COLUNAS).eq('id', true).maybeSingle(),
    supabase.from('academy_integracoes').select('ativo, ok').eq('nome', 'claude').maybeSingle(),
    supabase.from('academy_assistente_conhecimento').select('id', { count: 'exact', head: true }).eq('ativo', true),
    supabase.from('academy_assistente_conversas').select('id', { count: 'exact', head: true })
  ])
  carregando.value = false
  if (a.error || !a.data) {
    erro.value = a.error ? 'Não foi possível carregar o assistente. Tente de novo.' : 'A configuração do assistente não foi encontrada no banco.'
    return
  }
  config.value = lerConfig(a.data as ConfigAssistente)
  claudeLido.value = !c.error
  claude.value = (c.data as { ativo: boolean, ok: boolean | null } | null) ?? null
  if (!k.error) itensAtivos.value = k.count ?? 0
  if (!v.error) totalConversas.value = v.count ?? 0
}
onMounted(carregar)

const claudeLigado = computed(() => !!claude.value?.ativo)

/** Como o assistente está no site agora (com o que está salvo). */
const situacao = computed(() => {
  const c = config.value
  if (!c) return null
  if (!c.ativo) return { texto: 'Desligado no site', classe: 'border-border bg-muted text-muted-foreground', ponto: 'bg-muted-foreground/60' }
  if (claudeLido.value && !claudeLigado.value) return { texto: claude.value ? 'Fora do ar: Claude desligado' : 'Fora do ar: Claude não conectado', classe: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300', ponto: 'bg-amber-500' }
  return { texto: 'No ar no site', classe: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', ponto: 'bg-emerald-500' }
})

/** Aviso quando o Claude não está pronto (o assistente só aparece com os dois ligados). */
const avisoClaude = computed(() => {
  if (!claudeLido.value) return null
  const c = claude.value
  if (!c) {
    return {
      titulo: 'O Claude não está conectado',
      texto: 'Sem a chave do Claude, o assistente não aparece no site e o teste não responde. Conecte a chave em Configurações.',
      botao: 'Conectar o Claude'
    }
  }
  if (!c.ativo) {
    return {
      titulo: 'O Claude está desligado',
      texto: 'Enquanto ele estiver desligado, o assistente não aparece no site (mesmo ligado aqui) e o teste não responde.',
      botao: 'Ligar em Configurações'
    }
  }
  if (c.ok === false) {
    return {
      titulo: 'O último teste do Claude falhou',
      texto: 'O assistente pode não conseguir responder. Teste a conexão ou troque a chave em Configurações.',
      botao: 'Abrir Configurações'
    }
  }
  return null
})

function contagemDaAba(valor: Aba): number | null {
  if (valor === 'conhecimento') return itensAtivos.value
  if (valor === 'conversas') return totalConversas.value
  return null
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold">Assistente</h1>
        <p class="mt-1 text-sm text-muted-foreground">O “Tire suas dúvidas” do site: responde com o Claude sobre cursos, valores, datas e matrícula.</p>
      </div>
      <span v-if="situacao" class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs" :class="situacao.classe">
        <span class="h-1.5 w-1.5 rounded-full" :class="situacao.ponto" aria-hidden="true" />
        {{ situacao.texto }}
      </span>
    </div>

    <div class="flex gap-1 overflow-x-auto border-b border-border" role="tablist" aria-label="Seções do assistente">
      <button
        v-for="a in ABAS"
        :id="`aba-${a.valor}`"
        :key="a.valor"
        type="button"
        role="tab"
        :aria-selected="aba === a.valor"
        :aria-controls="`painel-${a.valor}`"
        class="-mb-px inline-flex h-10 shrink-0 items-center gap-2 border-b-2 px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
        :class="aba === a.valor ? 'border-violet-600 text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'"
        @click="aba = a.valor"
      >
        <i class="fa-solid text-[12px]" :class="a.icone" aria-hidden="true" />
        {{ a.titulo }}
        <span
          v-if="contagemDaAba(a.valor) !== null"
          class="rounded-full px-1.5 text-[11px] tabular-nums"
          :class="aba === a.valor ? 'bg-violet-500/15 text-violet-700 dark:text-violet-200' : 'bg-muted text-muted-foreground'"
        >{{ contagemDaAba(a.valor) }}</span>
      </button>
    </div>

    <!-- Carregando -->
    <div v-if="carregando" class="grid gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
      <div class="h-[28rem] rounded-2xl bg-muted motion-safe:animate-pulse" />
      <div class="hidden h-80 rounded-2xl bg-muted motion-safe:animate-pulse xl:block" />
    </div>

    <!-- Erro -->
    <div v-else-if="erro || !config" class="cartao-painel px-6 py-12 text-center">
      <span class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        <i class="fa-solid fa-circle-exclamation" aria-hidden="true" />
      </span>
      <p class="mt-4 text-sm text-muted-foreground">{{ erro || 'Não foi possível carregar o assistente.' }}</p>
      <AppButton class="mt-4" variant="outline" @click="carregar">Tentar de novo</AppButton>
    </div>

    <template v-else>
      <!-- Claude não está pronto -->
      <div
        v-if="avisoClaude && (aba === 'geral' || aba === 'testar')"
        class="flex flex-col gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 sm:flex-row sm:items-center"
        role="status"
      >
        <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300" aria-hidden="true">
          <i class="fa-solid fa-triangle-exclamation text-sm" />
        </span>
        <div class="min-w-0 flex-1">
          <p class="text-sm font-medium text-amber-900 dark:text-amber-100">{{ avisoClaude.titulo }}</p>
          <p class="mt-0.5 text-sm text-amber-800 dark:text-amber-200/90">{{ avisoClaude.texto }}</p>
        </div>
        <AppButton to="/painel/configuracoes" variant="outline" size="sm" class="shrink-0 !border-amber-500/40 bg-card/70 hover:!bg-amber-500/10">
          <i class="fa-solid fa-gear text-xs text-amber-700 dark:text-amber-300" aria-hidden="true" />
          {{ avisoClaude.botao }}
        </AppButton>
      </div>

      <section v-show="aba === 'geral'" id="painel-geral" role="tabpanel" aria-labelledby="aba-geral">
        <AssistenteGeral :config="config" :claude-ligado="claudeLigado" @salvo="config = $event" />
      </section>

      <section v-if="abertas.has('conhecimento')" v-show="aba === 'conhecimento'" id="painel-conhecimento" role="tabpanel" aria-labelledby="aba-conhecimento">
        <AssistenteConhecimento @contagem="itensAtivos = $event" />
      </section>

      <section v-if="abertas.has('testar')" v-show="aba === 'testar'" id="painel-testar" role="tabpanel" aria-labelledby="aba-testar">
        <AssistenteTestar :config="config" :claude-ligado="claudeLigado" :itens-ativos="itensAtivos" />
      </section>

      <section v-if="abertas.has('conversas')" v-show="aba === 'conversas'" id="painel-conversas" role="tabpanel" aria-labelledby="aba-conversas">
        <AssistenteConversas @total="totalConversas = $event" />
      </section>
    </template>
  </div>
</template>
