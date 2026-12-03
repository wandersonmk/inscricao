<script setup lang="ts">
// Aba Follow-up da Prospecção (<PainelProspeccaoFollowUp />): todos os
// interessados com data de retorno, da mais próxima para a mais longe, em
// cartões com a cor do prazo (vermelho, amarelo, verde) e o texto ("Ligar
// hoje", "Em 5 dias"...). Filtros por cor e por curso. Fechou ou foi
// descartado sai daqui. Clicar abre o contato.
import type { AtendenteProspeccao, ContatoProspeccao } from '#shared/types/prospeccao'
import { NIVEIS_INTERESSE } from '~/components/painel/formularios/Selo.vue'

interface CursoOpcao { id: string, nome: string }

const props = defineProps<{
  cursos: CursoOpcao[]
  atendentes: AtendenteProspeccao[]
  /** Muda quando um contato é registrado ou editado: recarrega. */
  versao: number
}>()
const emit = defineEmits<{ abrir: [contato: ContatoProspeccao] }>()

const supabase = useSupabase()
const LIMITE = 1000

const contatos = ref<ContatoProspeccao[]>([])
const carregando = ref(true)
const erro = ref('')
const faixa = ref<FaixaRetorno | ''>('')
const curso = ref('')

async function carregar() {
  carregando.value = true
  erro.value = ''
  const { data, error } = await supabase.from('academy_prospeccao_contatos')
    .select(COLUNAS_CONTATO)
    .in('status', ['novo', 'em_contato'])
    .not('retorno_em', 'is', null)
    .order('retorno_em', { ascending: true })
    .limit(LIMITE)
  carregando.value = false
  if (error) {
    erro.value = 'Não foi possível carregar o follow-up. Tente de novo.'
    return
  }
  contatos.value = (data ?? []) as ContatoProspeccao[]
}
onMounted(carregar)
watch(() => props.versao, () => { void carregar() })

const hoje = ref(hojeSaoPaulo())
const comPrazo = computed(() => contatos.value
  .map(c => ({ c, prazo: prazoDoRetorno(c.retorno_em, c.retorno_mes, hoje.value) }))
  .filter((x): x is { c: ContatoProspeccao, prazo: PrazoRetorno } => !!x.prazo)
  .sort((a, b) => a.prazo.dias - b.prazo.dias))

const doCurso = computed(() => comPrazo.value.filter(x => !curso.value || (curso.value === 'sem' ? !x.c.curso_id : x.c.curso_id === curso.value)))
const visiveis = computed(() => doCurso.value.filter(x => !faixa.value || x.prazo.faixa === faixa.value))
const contagem = (f: FaixaRetorno) => doCurso.value.filter(x => x.prazo.faixa === f).length

const opcoesCurso = computed(() => [{ valor: 'sem', rotulo: 'Sem curso definido' }, ...props.cursos.map(c => ({ valor: c.id, rotulo: c.nome }))])
const nomeDoCurso = (id: string | null) => props.cursos.find(c => c.id === id)?.nome ?? null
const nomeDoAtendente = (id: string | null) => props.atendentes.find(a => a.id === id)?.nome ?? null

defineExpose({ carregar })
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div role="radiogroup" aria-label="Filtrar pelo prazo" class="flex flex-wrap gap-1.5">
        <button
          type="button"
          role="radio"
          :aria-checked="!faixa"
          class="inline-flex min-h-[2.75rem] items-center gap-2 rounded-lg border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 sm:min-h-[2.25rem]"
          :class="!faixa ? 'border-violet-500/40 bg-violet-500/10 text-violet-800 dark:text-violet-100' : 'border-border bg-card text-muted-foreground hover:text-foreground'"
          @click="faixa = ''"
        >
          Todos <span class="rounded-full bg-muted px-1.5 text-[11px] tabular-nums">{{ doCurso.length }}</span>
        </button>
        <button
          v-for="f in LISTA_FAIXAS"
          :key="f"
          type="button"
          role="radio"
          :aria-checked="faixa === f"
          :title="FAIXA_RETORNO_INFO[f].filtro"
          class="inline-flex min-h-[2.75rem] items-center gap-2 rounded-lg border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 sm:min-h-[2.25rem]"
          :class="faixa === f ? FAIXA_RETORNO_INFO[f].classe : 'border-border bg-card text-muted-foreground hover:text-foreground'"
          @click="faixa = faixa === f ? '' : f"
        >
          <span class="h-2 w-2 rounded-full" :class="FAIXA_RETORNO_INFO[f].ponto" aria-hidden="true" />
          {{ FAIXA_RETORNO_INFO[f].rotulo }}
          <span class="rounded-full bg-muted px-1.5 text-[11px] tabular-nums text-muted-foreground">{{ contagem(f) }}</span>
        </button>
      </div>
      <div class="w-full sm:w-72">
        <label for="follow-up-curso" class="sr-only">Filtrar por curso</label>
        <AppSelect id="follow-up-curso" v-model="curso" :opcoes="opcoesCurso" placeholder="Todos os cursos" permitir-vazio />
      </div>
    </div>
    <p class="text-xs text-muted-foreground">
      <i class="fa-solid fa-circle-info mr-1 text-[10px]" aria-hidden="true" />
      {{ FAIXA_RETORNO_INFO.urgente.filtro }} · {{ FAIXA_RETORNO_INFO.perto.filtro }} · {{ FAIXA_RETORNO_INFO.longe.filtro }}. Quem fechou ou foi descartado sai do follow-up.
    </p>

    <p v-if="erro" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
      {{ erro }}
      <button type="button" class="ml-2 underline" @click="carregar">Tentar de novo</button>
    </p>

    <div v-if="carregando" class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      <div v-for="i in 3" :key="i" class="h-40 rounded-2xl bg-muted motion-safe:animate-pulse" />
    </div>

    <div v-else-if="!visiveis.length && !erro" class="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-14 text-center">
      <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-violet-600 dark:text-violet-300">
        <i class="fa-regular fa-calendar-check text-xl" aria-hidden="true" />
      </span>
      <p class="mx-auto mt-4 max-w-md text-sm text-muted-foreground">
        {{ comPrazo.length
          ? 'Nenhum contato com esse filtro.'
          : 'Ninguém com data de retorno ainda. Ao registrar um contato, escolha “Retornar em” (dia ou só o mês) e ele aparece aqui.' }}
      </p>
    </div>

    <ul v-else class="grid gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      <li v-for="{ c, prazo } in visiveis" :key="c.id">
        <button
          type="button"
          class="cartao-painel flex h-full w-full flex-col border-l-4 p-4 text-left transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          :class="FAIXA_RETORNO_INFO[prazo.faixa].borda"
          :aria-label="`${nomeDoContato(c)}: ${prazo.texto}. Abrir o contato`"
          @click="emit('abrir', c)"
        >
          <span class="flex w-full items-start gap-3">
            <PainelAvatar :nome="nomeDoContato(c)" tamanho="sm" />
            <span class="min-w-0 flex-1">
              <span class="block truncate font-medium">{{ nomeDoContato(c) }}</span>
              <span class="block truncate text-xs text-muted-foreground">{{ nomeDoCurso(c.curso_id) || 'Sem curso definido' }}</span>
            </span>
          </span>
          <span class="mt-3 flex flex-wrap items-center gap-1.5">
            <PainelProspeccaoPrazo :retorno="c.retorno_em" :so-mes="c.retorno_mes" data />
            <span v-if="c.interesse" class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]" :class="NIVEIS_INTERESSE[c.interesse].classe">
              <i class="fa-solid text-[10px]" :class="NIVEIS_INTERESSE[c.interesse].icone" aria-hidden="true" />
              {{ NIVEIS_INTERESSE[c.interesse].rotulo }}
            </span>
          </span>
          <span v-if="c.ultima_observacao" class="mt-2 line-clamp-2 text-sm text-muted-foreground">“{{ c.ultima_observacao }}”</span>
          <span class="mt-auto block pt-3 text-xs text-muted-foreground">
            <i class="fa-solid fa-headset mr-1 text-[10px]" aria-hidden="true" />
            {{ nomeDoAtendente(c.atendente_id) || 'Sem registro de quem' }}{{ c.ultimo_contato_em ? ` · ${formatarDataHora(c.ultimo_contato_em)}` : '' }}
          </span>
        </button>
      </li>
    </ul>
    <p v-if="contatos.length >= LIMITE" class="text-xs text-muted-foreground">Mostrando os {{ LIMITE }} retornos mais próximos.</p>
  </div>
</template>
