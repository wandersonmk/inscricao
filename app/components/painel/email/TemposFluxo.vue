<script setup lang="ts">
// Tempos de um fluxo de e-mail (<PainelEmailTemposFluxo fluxo="recuperacao" @mudou />):
// a equipe escolhe quanto tempo depois cada e-mail sai (minutos, horas ou dias).
// Fica guardado em academy_email_fluxo_passos e vale a partir do próximo envio.
import { MINUTOS_POR_UNIDADE, partesDaEspera, type UnidadeEspera } from '~/utils/esperaEmail'

type Fluxo = 'recuperacao' | 'boas_vindas' | 'pagamento_pendente'

const props = defineProps<{
  fluxo: Fluxo
  /** Nome de cada e-mail, na ordem dos passos (ex.: "Faltou pouco"). */
  nomes?: string[]
}>()
const emit = defineEmits<{
  /** Tempos salvos, em minutos, na ordem dos passos. */
  mudou: [minutos: number[]]
}>()

const supabase = useSupabase()

interface Linha { passo: number, valor: string, unidade: UnidadeEspera }

const linhas = ref<Linha[]>([])
const salvos = ref<number[]>([])
const carregando = ref(true)
const salvando = ref(false)
const erro = ref('')
const aviso = ref('')

const UNIDADES = [
  { valor: 'minutos', rotulo: 'minutos' },
  { valor: 'horas', rotulo: 'horas' },
  { valor: 'dias', rotulo: 'dias' }
]

/** Lembrete da turma (boas-vindas, passo 2): conta em dias antes da primeira aula. */
function ehAntesDaAula(passo: number): boolean {
  return props.fluxo === 'boas_vindas' && passo === 2
}

function depoisDoQue(passo: number): string {
  if (ehAntesDaAula(passo)) return 'antes da primeira aula'
  if (props.fluxo === 'boas_vindas') return 'depois do pagamento confirmado'
  if (props.fluxo === 'pagamento_pendente') return 'depois de chegar ao pagamento'
  return 'depois que a pessoa parou'
}

function montar(minutos: number[]) {
  salvos.value = minutos
  linhas.value = minutos.map((m, i) => {
    const partes = ehAntesDaAula(i + 1) ? { valor: Math.round(m / 1440), unidade: 'dias' as UnidadeEspera } : partesDaEspera(m)
    return { passo: i + 1, valor: String(partes.valor), unidade: partes.unidade }
  })
}

async function carregar() {
  carregando.value = true
  erro.value = ''
  const { data, error } = await supabase
    .from('academy_email_fluxo_passos')
    .select('passo, espera_minutos')
    .eq('fluxo', props.fluxo)
    .order('passo')
  carregando.value = false
  if (error || !data?.length) {
    erro.value = 'Não foi possível carregar os tempos. Atualize a página e tente de novo.'
    return
  }
  montar(data.map(d => d.espera_minutos as number))
}
onMounted(carregar)
watch(() => props.fluxo, carregar)

/** Minutos de cada linha; null onde o número não vale. */
const minutos = computed(() => linhas.value.map((l) => {
  const n = Number(l.valor.replace(',', '.'))
  if (l.valor.trim() === '' || !Number.isFinite(n) || n < 0) return null
  return Math.round(n * MINUTOS_POR_UNIDADE[l.unidade])
}))

const mudou = computed(() => minutos.value.some((m, i) => m !== salvos.value[i]))

/** Confere antes de mandar; devolve a frase do problema ou ''. */
function problema(): string {
  const ms = minutos.value
  if (ms.some(m => m === null)) return 'Preencha o tempo de todos os e-mails com um número.'
  const valores = ms as number[]
  if (props.fluxo === 'boas_vindas') {
    if (valores[0]! > 86400) return 'O tempo máximo é de 60 dias.'
    if (valores[1]! < 1440 || valores[1]! > 43200) return 'O lembrete da turma sai de 1 a 30 dias antes da primeira aula.'
    return ''
  }
  for (let i = 0; i < valores.length; i++) {
    if (valores[i]! < 10) return 'O tempo mínimo é de 10 minutos (os envios saem a cada 10 minutos).'
    if (valores[i]! > 86400) return 'O tempo máximo é de 60 dias.'
    if (i > 0 && valores[i]! < valores[i - 1]! + 30) return `O ${i + 1}º e-mail precisa sair pelo menos 30 minutos depois do ${i}º.`
  }
  return ''
}

const ERROS: Record<string, string> = {
  tempo_invalido: 'Um dos tempos está fora do permitido (de 10 minutos a 60 dias).',
  tempo_fora_de_ordem: 'Cada e-mail precisa sair pelo menos 30 minutos depois do anterior.',
  sem_acesso: 'Você não tem permissão para alterar os tempos.'
}

async function salvar() {
  if (salvando.value) return
  aviso.value = ''
  erro.value = problema()
  if (erro.value) return
  const valores = minutos.value as number[]
  salvando.value = true
  const { error } = await supabase.rpc('academy_email_fluxo_tempos', { p_fluxo: props.fluxo, p_minutos: valores })
  salvando.value = false
  if (error) {
    erro.value = ERROS[error.message] ?? 'Não foi possível salvar os tempos. Tente de novo.'
    return
  }
  montar(valores)
  aviso.value = 'Tempos salvos. Valem a partir do próximo envio.'
  emit('mudou', valores)
}

function desfazer() {
  erro.value = ''
  aviso.value = ''
  montar(salvos.value)
}

const CLASSE_NUMERO = 'h-10 w-20 rounded-lg border border-border bg-secondary px-3 text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50'
</script>

<template>
  <div class="space-y-3">
    <div v-if="carregando" class="h-24 rounded-xl bg-muted motion-safe:animate-pulse" aria-hidden="true" />

    <ul v-else-if="linhas.length" class="space-y-2">
      <li v-for="(l, i) in linhas" :key="l.passo" class="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm">
        <span class="min-w-0 basis-full text-muted-foreground sm:basis-44">
          {{ l.passo }}º e-mail<template v-if="props.nomes?.[i]"> · "{{ props.nomes[i] }}"</template>
        </span>
        <label :for="`tempo-${props.fluxo}-${l.passo}`" class="sr-only">Tempo do {{ l.passo }}º e-mail</label>
        <span>Enviar</span>
        <input
          :id="`tempo-${props.fluxo}-${l.passo}`"
          v-model="l.valor"
          type="number"
          inputmode="numeric"
          min="0"
          step="1"
          :class="CLASSE_NUMERO"
          :disabled="salvando"
          @input="aviso = ''; erro = ''"
        >
        <span v-if="ehAntesDaAula(l.passo)">dias</span>
        <div v-else class="w-32">
          <AppSelect
            :model-value="l.unidade"
            :opcoes="UNIDADES"
            :disabled="salvando"
            :aria-label="`Unidade do tempo do ${l.passo}º e-mail`"
            @update:model-value="l.unidade = $event as UnidadeEspera; aviso = ''; erro = ''"
          />
        </div>
        <span class="text-muted-foreground">{{ depoisDoQue(l.passo) }}</span>
      </li>
    </ul>

    <p v-if="props.fluxo === 'boas_vindas' && linhas.length" class="text-xs text-muted-foreground">
      No 1º e-mail, 0 quer dizer na hora (sai em até 10 minutos depois do pagamento).
    </p>

    <p v-if="erro" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-red-600 dark:text-red-300">{{ erro }}</p>
    <p v-if="aviso" role="status" class="rounded-xl bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-800 dark:text-emerald-200">
      <i class="fa-solid fa-check mr-1 text-xs" aria-hidden="true" /> {{ aviso }}
    </p>

    <div v-if="linhas.length && mudou" class="flex flex-wrap gap-2">
      <AppButton size="sm" :loading="salvando" @click="salvar">Salvar tempos</AppButton>
      <AppButton variant="ghost" size="sm" :disabled="salvando" @click="desfazer">Desfazer</AppButton>
    </div>
  </div>
</template>
