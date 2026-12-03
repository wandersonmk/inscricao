<script setup lang="ts">
// Palestras do painel: números do topo, lista (próximas, já aconteceram ou
// todas) com data, situação, link para copiar e quantos concluíram, quantos
// começaram e desistiram e quantos foram. Criar (em branco ou com IA),
// editar, ligar/desligar as inscrições e excluir.
// ?nova=1 (botão "Nova palestra" de Cursos) abre o cadastro em branco; a
// palestra montada pela IA (gaveta "Criar com IA") abre o cadastro preenchido.
definePageMeta({ layout: 'painel', middleware: 'equipe' })
useHead({ title: 'Palestras' })

const supabase = useSupabase()
const rota = useRoute()
const router = useRouter()

const palestras = ref<PalestraPainel[]>([])
const carregando = ref(true)
const erro = ref('')
const aviso = ref('')
let esperaAviso: ReturnType<typeof setTimeout> | undefined

function avisar(texto: string) {
  aviso.value = texto
  clearTimeout(esperaAviso)
  esperaAviso = setTimeout(() => { aviso.value = '' }, 5000)
}
onBeforeUnmount(() => clearTimeout(esperaAviso))

async function carregar() {
  carregando.value = true
  erro.value = ''
  const { data, error } = await supabase.from('academy_palestras_painel').select('*').order('data_hora', { ascending: true })
  carregando.value = false
  if (error) {
    erro.value = 'Não foi possível carregar as palestras. Tente de novo.'
    return
  }
  palestras.value = (data ?? []) as PalestraPainel[]
}

// ---- Filtro ----------------------------------------------------------------------------
type Filtro = 'proximas' | 'passadas' | 'todas'
const FILTROS: { valor: Filtro, rotulo: string }[] = [
  { valor: 'proximas', rotulo: 'Próximas' },
  { valor: 'passadas', rotulo: 'Já aconteceram' },
  { valor: 'todas', rotulo: 'Todas' }
]
const filtro = ref<Filtro>('proximas')
const agora = ref(Date.now())

const jaAconteceu = (p: PalestraPainel) => fimDaPalestra(p).getTime() <= agora.value
const proximas = computed(() => palestras.value.filter(p => !jaAconteceu(p)))
const passadas = computed(() => palestras.value.filter(jaAconteceu).reverse())
const visiveis = computed(() => (filtro.value === 'proximas' ? proximas.value : filtro.value === 'passadas' ? passadas.value : [...proximas.value, ...passadas.value]))
const contagem = (f: Filtro) => (f === 'proximas' ? proximas.value.length : f === 'passadas' ? passadas.value.length : palestras.value.length)

const numeros = computed(() => ({
  proximas: proximas.value.length,
  concluidas: palestras.value.reduce((s, p) => s + p.concluidas, 0),
  desistiram: palestras.value.reduce((s, p) => s + p.desistiram, 0),
  presentes: palestras.value.reduce((s, p) => s + p.presentes, 0)
}))

const situacao = (p: PalestraPainel) => SITUACAO_PALESTRA_PAINEL[situacaoDaPalestra(p, p.concluidas, new Date(agora.value))]

/** 0 a 100: vagas ocupadas (null sem limite). */
function ocupacao(p: PalestraPainel): number | null {
  return p.vagas ? Math.min(100, Math.round((p.concluidas / p.vagas) * 100)) : null
}

// ---- Cadastro ----------------------------------------------------------------------------
const editorAberto = ref(false)
const editando = ref<Palestra | null>(null)
const rascunho = ref<RascunhoPalestra | null>(null)

function nova() {
  editando.value = null
  rascunho.value = null
  editorAberto.value = true
}

function editar(p: Palestra) {
  editando.value = p
  rascunho.value = null
  editorAberto.value = true
}

function aoSalvar(p: Palestra) {
  const criada = !palestras.value.some(x => x.id === p.id)
  avisar(criada ? `Palestra “${p.titulo}” criada. Copie o link no cartão para divulgar.` : 'Alterações salvas.')
  if (criada) filtro.value = fimDaPalestra(p).getTime() <= Date.now() ? 'passadas' : 'proximas'
  void carregar()
}

// Palestra montada pela IA (gaveta "Criar com IA"): abre o cadastro preenchido.
const rascunhoIA = useState<RascunhoPalestra | null>('palestra-rascunho-ia', () => null)
watch(rascunhoIA, (r) => {
  if (!r) return
  editando.value = null
  rascunho.value = r
  editorAberto.value = true
  rascunhoIA.value = null
}, { immediate: true })

const iaAberto = ref(false)

// ---- Ligar / desligar ---------------------------------------------------------------------
const mudando = ref(new Set<string>())
async function mudarAtivo(p: PalestraPainel, ativo: boolean) {
  const antes = p.ativo
  p.ativo = ativo
  mudando.value = new Set(mudando.value).add(p.id)
  const { error } = await supabase.from('academy_palestras').update({ ativo, atualizado_em: new Date().toISOString() }).eq('id', p.id)
  const resto = new Set(mudando.value)
  resto.delete(p.id)
  mudando.value = resto
  if (error) {
    p.ativo = antes
    avisar('Não foi possível mudar agora. Tente de novo.')
  }
}

// ---- Excluir ------------------------------------------------------------------------------
const removendo = ref<PalestraPainel | null>(null)
const removendoAberto = computed({
  get: () => removendo.value !== null,
  set: (aberto) => { if (!aberto && !excluindo.value) removendo.value = null }
})
const excluindo = ref(false)
const erroExclusao = ref('')

function pedirExclusao(p: PalestraPainel) {
  erroExclusao.value = ''
  removendo.value = p
}

async function excluir() {
  const p = removendo.value
  if (!p) return
  excluindo.value = true
  erroExclusao.value = ''
  const { error, count } = await supabase.from('academy_palestras').delete({ count: 'exact' }).eq('id', p.id)
  excluindo.value = false
  if (error || !count) {
    erroExclusao.value = 'Não foi possível excluir. Tente de novo.'
    return
  }
  palestras.value = palestras.value.filter(x => x.id !== p.id)
  removendo.value = null
  avisar(`Palestra “${p.titulo}” excluída.`)
}

// ---- Abrir ---------------------------------------------------------------------------------
let relogio: ReturnType<typeof setInterval> | undefined
onMounted(async () => {
  relogio = setInterval(() => { agora.value = Date.now() }, 60_000)
  if (rota.query.nova) {
    nova()
    void router.replace({ query: {} })
  }
  await carregar()
  // Sem nenhuma próxima, mostra as que já aconteceram.
  if (!proximas.value.length && passadas.value.length) filtro.value = 'passadas'
})
onBeforeUnmount(() => clearInterval(relogio))

const BOTAO_ICONE = 'flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50'
/** "Criar com IA": mesmo tamanho do AppButton, com o destaque violeta/fúcsia da IA. */
const BOTAO_IA = 'inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-violet-500/30 bg-gradient-to-r from-violet-500/[0.08] to-fuchsia-500/[0.08] px-4 text-sm font-normal text-violet-800 transition-colors hover:border-violet-500/50 hover:from-violet-500/15 hover:to-fuchsia-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-violet-200'
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold">Palestras</h1>
        <p class="mt-1 text-sm text-muted-foreground">
          Inscrição com nome e WhatsApp no primeiro passo, ingresso com QR Code no fim e quem concluiu ou desistiu.
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" :class="BOTAO_IA" @click="iaAberto = true">
          <i class="fa-regular fa-comment-dots text-[13px] text-violet-600 dark:text-violet-300" aria-hidden="true" /> Criar com IA
        </button>
        <AppButton @click="nova">
          <i class="fa-solid fa-plus text-xs" aria-hidden="true" /> Nova palestra
        </AppButton>
      </div>
    </div>

    <!-- Números -->
    <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <PainelKpi rotulo="Próximas palestras" icone="fa-calendar-days" tom="violeta" :valor="String(numeros.proximas)" detalhe="ainda vão acontecer" :carregando="carregando" />
      <PainelKpi rotulo="Inscrições concluídas" icone="fa-ticket" tom="esmeralda" :valor="String(numeros.concluidas)" detalhe="com ingresso" :carregando="carregando" />
      <PainelKpi rotulo="Começaram e desistiram" icone="fa-person-walking-arrow-right" tom="ambar" :valor="String(numeros.desistiram)" detalhe="nome e WhatsApp, sem concluir" :carregando="carregando" />
      <PainelKpi rotulo="Presenças" icone="fa-user-check" tom="azul" :valor="String(numeros.presentes)" detalhe="check-in na entrada" :carregando="carregando" />
    </div>

    <p v-if="erro" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
      {{ erro }}
      <button type="button" class="ml-2 underline" @click="carregar">Tentar de novo</button>
    </p>
    <p v-if="aviso" role="status" class="rounded-xl bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-800 dark:text-emerald-200">
      <i class="fa-solid fa-check mr-1 text-xs" aria-hidden="true" /> {{ aviso }}
    </p>

    <!-- Filtro -->
    <div v-if="!carregando && palestras.length" role="tablist" aria-label="Quais palestras mostrar" class="inline-flex rounded-xl border border-border bg-card/80 p-1">
      <button
        v-for="f in FILTROS"
        :key="f.valor"
        type="button"
        role="tab"
        :aria-selected="filtro === f.valor"
        class="inline-flex h-8 items-center gap-2 rounded-lg px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
        :class="filtro === f.valor ? 'bg-violet-500/10 text-violet-800 dark:text-violet-100' : 'text-muted-foreground hover:text-foreground'"
        @click="filtro = f.valor"
      >
        {{ f.rotulo }}
        <span class="rounded-full bg-muted px-1.5 text-[11px] tabular-nums">{{ contagem(f.valor) }}</span>
      </button>
    </div>

    <!-- Carregando -->
    <div v-if="carregando" class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      <div v-for="n in 3" :key="n" class="h-60 rounded-2xl bg-muted motion-safe:animate-pulse" />
    </div>

    <!-- Nenhuma -->
    <div v-else-if="!palestras.length && !erro" class="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
      <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-violet-600 dark:text-violet-300">
        <i class="fa-solid fa-microphone-lines text-xl" aria-hidden="true" />
      </span>
      <h2 class="mt-4 text-[15px] font-medium">Crie a primeira palestra</h2>
      <p class="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
        Escolha data, hora, local e o que perguntar. Cada palestra ganha um link curto; quem se inscreve recebe um ingresso com QR Code.
      </p>
      <div class="mt-6 flex flex-wrap justify-center gap-2">
        <button type="button" :class="BOTAO_IA" @click="iaAberto = true">
          <i class="fa-regular fa-comment-dots text-[13px] text-violet-600 dark:text-violet-300" aria-hidden="true" /> Criar com IA
        </button>
        <AppButton @click="nova">Cadastrar palestra</AppButton>
      </div>
    </div>

    <div v-else-if="!visiveis.length && !erro" class="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
      {{ filtro === 'proximas' ? 'Nenhuma palestra marcada para os próximos dias.' : 'Nenhuma palestra aconteceu ainda.' }}
    </div>

    <!-- Lista -->
    <div v-else class="grid items-stretch gap-3 md:grid-cols-2 xl:grid-cols-3">
      <article v-for="p in visiveis" :key="p.id" class="cartao-palestra flex flex-col" :class="{ apagada: jaAconteceu(p) || !p.ativo }">
        <span class="faixa" aria-hidden="true" :style="{ backgroundImage: `linear-gradient(90deg, ${p.aparencia.cor || '#7c3aed'}, ${p.aparencia.cor2 || p.aparencia.cor || '#d946ef'})` }" />
        <div class="relative flex-1 p-4 pt-5">
          <div class="flex items-start justify-between gap-2">
            <NuxtLink :to="`/painel/palestras/${p.id}`" class="min-w-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
              <h2 class="line-clamp-2 text-[15px] font-medium leading-snug hover:text-violet-700 dark:hover:text-violet-300">{{ p.titulo }}</h2>
              <p v-if="p.palestrante" class="mt-0.5 truncate text-xs text-muted-foreground">com {{ p.palestrante }}</p>
            </NuxtLink>
            <div class="-mr-1.5 -mt-1 flex shrink-0">
              <button type="button" :class="BOTAO_ICONE" aria-label="Editar palestra" title="Editar" @click="editar(p)">
                <i class="fa-solid fa-pen text-xs" aria-hidden="true" />
              </button>
              <button type="button" :class="[BOTAO_ICONE, 'hover:!text-red-600 dark:hover:!text-red-300']" aria-label="Excluir palestra" title="Excluir" @click="pedirExclusao(p)">
                <i class="fa-solid fa-trash text-xs" aria-hidden="true" />
              </button>
            </div>
          </div>

          <ul class="mt-3 space-y-1.5 text-[13px]">
            <li class="flex items-start gap-2">
              <i class="fa-regular fa-calendar mt-0.5 w-4 text-center text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" />
              <span>{{ diaDaPalestra(p.data_hora, true) }} · {{ horarioDaPalestra(p) }}</span>
            </li>
            <li v-if="p.local || p.endereco" class="flex items-start gap-2 text-muted-foreground">
              <i class="fa-solid fa-location-dot mt-0.5 w-4 text-center text-xs" aria-hidden="true" />
              <span class="min-w-0 truncate" :title="[p.local, p.endereco].filter(Boolean).join(' · ')">{{ p.local || p.endereco }}</span>
            </li>
          </ul>

          <div class="mt-3 flex flex-wrap gap-1.5 text-[11px]">
            <span class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5" :class="situacao(p).classe">
              <span class="h-1.5 w-1.5 rounded-full" :class="situacao(p).ponto" aria-hidden="true" />
              {{ situacao(p).rotulo }}
            </span>
            <span class="rounded-full border border-border px-2 py-0.5 text-muted-foreground">
              {{ p.campos.length + 2 }} campos
            </span>
          </div>

          <!-- Contagens -->
          <NuxtLink :to="`/painel/palestras/${p.id}`" class="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-muted/50 p-2.5 text-center transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
            <span>
              <span class="block text-lg font-medium leading-tight tabular-nums text-emerald-700 dark:text-emerald-300">{{ p.concluidas }}</span>
              <span class="block text-[11px] text-muted-foreground">concluíram</span>
            </span>
            <span>
              <span class="block text-lg font-medium leading-tight tabular-nums text-amber-700 dark:text-amber-300">{{ p.desistiram }}</span>
              <span class="block text-[11px] text-muted-foreground">desistiram</span>
            </span>
            <span>
              <span class="block text-lg font-medium leading-tight tabular-nums text-sky-700 dark:text-sky-300">{{ p.presentes }}</span>
              <span class="block text-[11px] text-muted-foreground">presentes</span>
            </span>
          </NuxtLink>
          <div v-if="ocupacao(p) !== null" class="mt-2.5">
            <div class="flex justify-between text-[11px] text-muted-foreground">
              <span>Vagas</span>
              <span class="tabular-nums">{{ p.concluidas }} de {{ p.vagas }}</span>
            </div>
            <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" :aria-valuenow="ocupacao(p)!" aria-valuemin="0" aria-valuemax="100" :aria-label="`Vagas ocupadas: ${ocupacao(p)}%`">
              <div class="h-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500" :style="{ width: `${ocupacao(p)}%` }" />
            </div>
          </div>
          <p v-if="p.iniciadas > p.desistiram" class="mt-2 text-[11px] text-sky-700 dark:text-sky-300">
            <i class="fa-solid fa-pen mr-1 text-[9px]" aria-hidden="true" />{{ p.iniciadas - p.desistiram }} preenchendo agora
          </p>
        </div>

        <!-- Rodapé: link e inscrições abertas -->
        <div class="relative flex items-center justify-between gap-2 border-t border-border/80 bg-muted/30 px-4 py-2">
          <PainelFormulariosLinkCurto :codigo="p.codigo" :ativo="p.ativo" rota="p" class="min-w-0" />
          <PainelInterruptor
            :model-value="p.ativo"
            :rotulo="p.ativo ? 'Inscrições abertas' : 'Inscrições fechadas'"
            sem-rotulo
            :disabled="mudando.has(p.id)"
            @update:model-value="mudarAtivo(p, $event)"
          />
        </div>
      </article>
    </div>

    <PainelPalestrasEditor v-model="editorAberto" :palestra="editando" :rascunho="rascunho" @salvo="aoSalvar" />
    <!-- Na gaveta dá para trocar para Curso: o curso criado abre na página Cursos. -->
    <PainelCursosAssistente v-model="iaAberto" modo-inicial="palestra" @abrir="navigateTo('/painel/cursos')" />

    <AppModal v-model="removendoAberto" titulo="Excluir palestra" :travado="excluindo">
      <div v-if="removendo" class="space-y-3 text-sm">
        <p>Excluir <strong class="font-medium">{{ removendo.titulo }}</strong>?</p>
        <ul class="list-disc space-y-1 pl-5 text-muted-foreground">
          <li>O link de inscrição para de funcionar.</li>
          <li v-if="removendo.concluidas + removendo.iniciadas">
            As {{ removendo.concluidas + removendo.iniciadas }} inscrições (e os ingressos) também são apagadas.
          </li>
          <li>Para só parar as inscrições, desligue a chave no cartão.</li>
        </ul>
        <p class="text-muted-foreground">Não dá para desfazer.</p>
        <p v-if="erroExclusao" role="alert" class="text-red-600 dark:text-red-300">{{ erroExclusao }}</p>
      </div>
      <template #rodape>
        <AppButton variant="ghost" :disabled="excluindo" @click="removendo = null">Cancelar</AppButton>
        <AppButton variant="destructive" :loading="excluindo" @click="excluir">Excluir palestra</AppButton>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
/* Cartão da palestra: o mesmo estilo dos cursos, com a faixa na cor da palestra. */
.cartao-palestra {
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
.cartao-palestra:hover {
  border-color: rgb(139 92 246 / 0.35);
}
@media (prefers-reduced-motion: no-preference) {
  .cartao-palestra:hover {
    transform: translateY(-2px);
  }
}
.faixa {
  position: absolute;
  inset: 0 0 auto 0;
  height: 3px;
}
.cartao-palestra.apagada {
  background-image: none;
}
.cartao-palestra.apagada .faixa {
  opacity: 0.35;
}
:global(.dark) .cartao-palestra {
  background-image:
    radial-gradient(120% 90% at 0% 0%, rgb(139 92 246 / 0.14), transparent 55%),
    radial-gradient(90% 80% at 100% 100%, rgb(217 70 239 / 0.08), transparent 60%);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.04),
    0 18px 36px -20px rgb(0 0 0 / 0.85);
}
:global(.dark) .cartao-palestra.apagada {
  background-image: none;
}
</style>
