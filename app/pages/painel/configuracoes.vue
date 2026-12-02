<script setup lang="ts">
definePageMeta({ layout: 'painel', middleware: 'equipe' })
useHead({ title: 'Configurações' })

interface Integracao {
  nome: 'claude'
  final: string | null
  atualizado_em: string
  testado_em: string | null
  ok: boolean | null
  ativo: boolean
}

const supabase = useSupabase()
const { enviar } = useApiPainel()

type Aba = 'integracoes'
const ABAS: { valor: Aba, titulo: string, icone: string }[] = [
  { valor: 'integracoes', titulo: 'Integrações', icone: 'fa-plug' }
]
const aba = ref<Aba>('integracoes')

const claude = ref<Integracao | null>(null)
const carregando = ref(true)
const erroCarregar = ref('')

async function carregar() {
  carregando.value = true
  erroCarregar.value = ''
  const { data, error } = await supabase.from('academy_integracoes').select('*').eq('nome', 'claude').maybeSingle()
  carregando.value = false
  if (error) erroCarregar.value = 'Não foi possível carregar as integrações.'
  else claude.value = data as Integracao | null
}
onMounted(carregar)

// ---- Situação ---------------------------------------------------------------
const situacao = computed(() => {
  const c = claude.value
  if (!c) return { texto: 'Não conectado', classe: 'border-border bg-muted text-muted-foreground', ponto: 'bg-muted-foreground/60' }
  if (!c.ativo) return { texto: 'Desligado', classe: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300', ponto: 'bg-amber-500' }
  if (c.ok === false) return { texto: 'Com problema', classe: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300', ponto: 'bg-rose-500' }
  return { texto: 'Conectado', classe: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', ponto: 'bg-emerald-500' }
})

// ---- Trocar ou conectar a chave ---------------------------------------------
const editando = ref(false)
const novaChave = ref('')
const mostrarChave = ref(false)
const salvando = ref(false)
const erroChave = ref('')
const aviso = ref<{ ok: boolean, texto: string } | null>(null)

function abrirEdicao() {
  editando.value = true
  novaChave.value = ''
  erroChave.value = ''
  aviso.value = null
}

async function salvarChave() {
  const chave = novaChave.value.trim()
  if (!/^sk-ant-[\w-]{20,}$/.test(chave)) {
    erroChave.value = 'Cole a chave completa (começa com sk-ant-).'
    return
  }
  salvando.value = true
  erroChave.value = ''
  try {
    const r = await enviar<{ final: string }>('/api/ia/chave', { chave })
    novaChave.value = ''
    editando.value = false
    aviso.value = { ok: true, texto: `Chave testada e salva (termina em ${r.final}).` }
    await carregar()
  } catch (erro) {
    erroChave.value = mensagemDoErro(erro, 'Não foi possível salvar a chave. Tente de novo.')
  } finally {
    salvando.value = false
  }
}

// ---- Testar e ligar/desligar ------------------------------------------------
const testando = ref(false)
async function testar() {
  testando.value = true
  aviso.value = null
  try {
    const r = await enviar<{ ok: boolean, mensagem: string }>('/api/ia/testar')
    aviso.value = { ok: r.ok, texto: r.mensagem }
    await carregar()
  } catch (erro) {
    aviso.value = { ok: false, texto: mensagemDoErro(erro, 'Não foi possível testar agora.') }
  } finally {
    testando.value = false
  }
}

const mudandoAtivo = ref(false)
const ativo = computed({
  get: () => claude.value?.ativo ?? false,
  set: async (valor: boolean) => {
    if (!claude.value) return
    mudandoAtivo.value = true
    aviso.value = null
    const { error } = await supabase.rpc('academy_claude_ativar', { dados: { ativo: valor } })
    mudandoAtivo.value = false
    if (error) aviso.value = { ok: false, texto: 'Não foi possível mudar agora. Tente de novo.' }
    else {
      claude.value = { ...claude.value, ativo: valor }
      aviso.value = { ok: true, texto: valor ? 'Claude ligado: a IA volta a funcionar no painel e no site.' : 'Claude desligado: o assistente do site some e a IA do painel para. A chave continua guardada.' }
    }
  }
})

const USOS = [
  { icone: 'fa-wand-magic-sparkles', texto: 'Cria e ajusta formulários a partir de um pedido em texto.' },
  { icone: 'fa-bullseye', texto: 'Analisa o interesse de cada lead e resume o que os formulários mostram.' },
  { icone: 'fa-comments', texto: 'Responde no assistente do site (cursos, valores, datas, matrícula).' }
]
</script>

<template>
  <div class="space-y-5">
    <div>
      <h1 class="text-xl font-semibold">Configurações</h1>
      <p class="mt-1 text-sm text-muted-foreground">Conexões com outros serviços e ajustes do painel.</p>
    </div>

    <div class="flex gap-1 border-b border-border" role="tablist" aria-label="Seções das configurações">
      <button
        v-for="a in ABAS"
        :key="a.valor"
        type="button"
        role="tab"
        :aria-selected="aba === a.valor"
        class="-mb-px inline-flex h-10 items-center gap-2 border-b-2 px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
        :class="aba === a.valor ? 'border-violet-600 text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'"
        @click="aba = a.valor"
      >
        <i class="fa-solid text-[12px]" :class="a.icone" aria-hidden="true" />
        {{ a.titulo }}
      </button>
    </div>

    <section v-if="aba === 'integracoes'" role="tabpanel" aria-label="Integrações" class="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
      <article class="cartao-painel overflow-hidden">
        <!-- Cabeçalho do conector -->
        <header class="flex flex-wrap items-start gap-4 p-5">
          <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#d97757]/10 text-[#c2410c] ring-1 ring-inset ring-[#d97757]/20 dark:text-[#f0a285]" aria-hidden="true">
            <i class="fa-solid fa-asterisk text-lg" />
          </span>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-[15px] font-medium">Claude (Anthropic)</h2>
              <span v-if="!carregando" class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px]" :class="situacao.classe">
                <span class="h-1.5 w-1.5 rounded-full" :class="situacao.ponto" aria-hidden="true" />
                {{ situacao.texto }}
              </span>
            </div>
            <p class="mt-1 text-sm text-muted-foreground">Inteligência artificial do painel e do assistente do site. Modelo: Claude Sonnet 5.5 (inteligente e econômico).</p>
          </div>
          <PainelInterruptor v-if="claude" v-model="ativo" rotulo="Ligado" :disabled="mudandoAtivo" />
        </header>

        <div class="space-y-4 border-t border-border p-5">
          <div v-if="carregando" class="h-16 rounded-lg bg-muted motion-safe:animate-pulse" />
          <p v-else-if="erroCarregar" class="text-sm text-rose-600 dark:text-rose-400" role="alert">
            {{ erroCarregar }}
            <button type="button" class="underline underline-offset-2" @click="carregar">Tentar de novo</button>
          </p>

          <template v-else>
            <!-- Chave atual -->
            <dl v-if="claude" class="grid gap-3 text-sm sm:grid-cols-3">
              <div class="rounded-lg bg-muted/50 px-3 py-2.5">
                <dt class="text-xs text-muted-foreground">Chave</dt>
                <dd class="mt-0.5 font-mono tracking-wide">sk-ant-••••{{ claude.final }}</dd>
              </div>
              <div class="rounded-lg bg-muted/50 px-3 py-2.5">
                <dt class="text-xs text-muted-foreground">Salva em</dt>
                <dd class="mt-0.5">{{ formatarDataHora(claude.atualizado_em) }}</dd>
              </div>
              <div class="rounded-lg bg-muted/50 px-3 py-2.5">
                <dt class="text-xs text-muted-foreground">Último teste</dt>
                <dd class="mt-0.5 flex items-center gap-1.5">
                  <i
                    v-if="claude.ok !== null"
                    class="fa-solid text-[11px]"
                    :class="claude.ok ? 'fa-circle-check text-emerald-600 dark:text-emerald-400' : 'fa-circle-xmark text-rose-600 dark:text-rose-400'"
                    aria-hidden="true"
                  />
                  {{ claude.testado_em ? formatarDataHora(claude.testado_em) : 'Nunca' }}
                </dd>
              </div>
            </dl>
            <p v-else class="text-sm text-muted-foreground">
              Cole a chave da API do Claude para ligar a IA. Ela é criada em
              <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener" class="text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">console.anthropic.com</a>
              (API Keys).
            </p>

            <!-- Colar chave nova -->
            <form v-if="editando || !claude" class="space-y-2" @submit.prevent="salvarChave">
              <label for="chave-claude" class="text-sm">{{ claude ? 'Nova chave' : 'Chave da API' }}</label>
              <div class="flex flex-col gap-2 sm:flex-row">
                <div class="relative flex-1">
                  <input
                    id="chave-claude"
                    v-model="novaChave"
                    :type="mostrarChave ? 'text' : 'password'"
                    autocomplete="off"
                    spellcheck="false"
                    placeholder="sk-ant-..."
                    class="h-10 w-full rounded-lg border bg-background px-3 pr-10 font-mono text-sm outline-none transition-colors focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20"
                    :class="erroChave ? 'border-rose-500' : 'border-border'"
                    :aria-invalid="!!erroChave"
                    aria-describedby="chave-claude-ajuda"
                  >
                  <button
                    type="button"
                    class="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
                    :aria-label="mostrarChave ? 'Esconder a chave' : 'Mostrar a chave'"
                    @click="mostrarChave = !mostrarChave"
                  >
                    <i class="fa-regular text-sm" :class="mostrarChave ? 'fa-eye-slash' : 'fa-eye'" aria-hidden="true" />
                  </button>
                </div>
                <div class="flex gap-2">
                  <AppButton type="submit" :loading="salvando">Testar e salvar</AppButton>
                  <AppButton v-if="claude" variant="ghost" :disabled="salvando" @click="editando = false">Cancelar</AppButton>
                </div>
              </div>
              <p v-if="erroChave" class="text-xs text-rose-600 dark:text-rose-400" role="alert">{{ erroChave }}</p>
              <p id="chave-claude-ajuda" class="text-xs text-muted-foreground">
                <i class="fa-solid fa-lock mr-1 text-[10px]" aria-hidden="true" />
                Antes de salvar, a chave é testada no Claude. Ela fica cifrada no cofre do banco e nunca aparece no navegador.
              </p>
            </form>

            <div v-if="claude && !editando" class="flex flex-wrap gap-2">
              <AppButton variant="outline" size="sm" :loading="testando" @click="testar">
                <i v-if="!testando" class="fa-solid fa-plug-circle-check text-xs" aria-hidden="true" />
                Testar conexão
              </AppButton>
              <AppButton variant="ghost" size="sm" @click="abrirEdicao">
                <i class="fa-solid fa-key text-xs" aria-hidden="true" />
                Trocar chave
              </AppButton>
            </div>

            <p
              v-if="aviso"
              class="flex items-start gap-2 rounded-lg px-3 py-2 text-sm"
              :class="aviso.ok ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200' : 'bg-rose-500/10 text-rose-800 dark:text-rose-200'"
              role="status"
            >
              <i class="fa-solid mt-0.5 text-xs" :class="aviso.ok ? 'fa-circle-check' : 'fa-triangle-exclamation'" aria-hidden="true" />
              {{ aviso.texto }}
            </p>
          </template>
        </div>

      </article>

      <!-- Ao lado: para que serve e como pegar a chave -->
      <aside class="space-y-4">
        <div class="cartao-painel p-5">
          <h2 class="text-[15px] font-medium">O que o Claude faz aqui</h2>
          <ul class="mt-3 space-y-3">
            <li v-for="u in USOS" :key="u.icone" class="flex items-start gap-3 text-sm text-muted-foreground">
              <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-300" aria-hidden="true">
                <i class="fa-solid text-[12px]" :class="u.icone" />
              </span>
              <span class="pt-1.5">{{ u.texto }}</span>
            </li>
          </ul>
        </div>
        <div class="cartao-painel p-5">
          <h2 class="text-[15px] font-medium">Como conseguir a chave</h2>
          <ol class="mt-3 space-y-2 text-sm text-muted-foreground">
            <li class="flex gap-2.5"><span class="numero">1</span>Entre em <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener" class="text-violet-700 hover:underline dark:text-violet-300">console.anthropic.com</a>.</li>
            <li class="flex gap-2.5"><span class="numero">2</span>Em API Keys, crie uma chave nova.</li>
            <li class="flex gap-2.5"><span class="numero">3</span>Cole aqui ao lado em "Trocar chave". Ela é testada antes de salvar.</li>
          </ol>
          <p class="mt-3 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            O uso é cobrado pela Anthropic na conta dona da chave. Desligue aqui para parar tudo na hora.
          </p>
        </div>
      </aside>
    </section>
  </div>
</template>

<style scoped>
.numero {
  @apply flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-600 text-[11px] tabular-nums text-white;
}
</style>
