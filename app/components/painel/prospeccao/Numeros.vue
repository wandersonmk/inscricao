<script setup lang="ts">
// Dashboard da Prospecção (<PainelProspeccaoNumeros />): números do topo
// (total, contatados, fecharam, taxa de fechamento, não atenderam, sem
// sucesso), contatos por resultado e por interesse (barras), por quem ligou
// (contatos feitos, leads, fechamentos) e por curso. Respeita os filtros de
// curso e de quem ligou; clicar numa pessoa ou num curso filtra a lista.
// Os quadros de detalhe ficam recolhidos ("Ver detalhes") para a lista de
// contatos aparecer logo; a escolha fica salva neste navegador.
import type { NivelInteresse } from '#shared/types/formularios'
import type { AtendenteProspeccao, AtendimentoProspeccao, ResumoProspeccao } from '#shared/types/prospeccao'
import type { ItemBarra } from '~/components/painel/formularios/Barras.vue'
import { NIVEIS_INTERESSE } from '~/components/painel/formularios/Selo.vue'

interface CursoOpcao { id: string, nome: string }

const props = defineProps<{
  resumo: ResumoProspeccao[]
  atendimentos: AtendimentoProspeccao[]
  cursos: CursoOpcao[]
  atendentes: AtendenteProspeccao[]
  /** Filtros da página ('' = todos; 'sem' = sem curso / sem ninguém). */
  curso: string
  atendente: string
  carregando: boolean
  erro: boolean
}>()
const emit = defineEmits<{ 'tentar-de-novo': [], curso: [id: string], atendente: [id: string] }>()

const casa = (valor: string | null, filtro: string) => !filtro || (filtro === 'sem' ? valor === null : valor === filtro)

/** Contatos com os dois filtros (curso e quem fez o último contato). */
const linhas = computed(() => props.resumo.filter(r => casa(r.curso_id, props.curso) && casa(r.atendente_id, props.atendente)))
const somar = (lista: ResumoProspeccao[]) => lista.reduce((s, r) => s + r.total, 0)

const n = computed(() => {
  const total = somar(linhas.value)
  const novos = somar(linhas.value.filter(r => r.status === 'novo'))
  const fecharam = somar(linhas.value.filter(r => r.status === 'convertido'))
  const descartados = somar(linhas.value.filter(r => r.status === 'descartado'))
  const naoAtenderam = somar(linhas.value.filter(r => r.ultimo_resultado === 'nao_atendeu'))
  const contatados = total - novos
  const hoje = props.atendimentos
    .filter(a => casa(a.curso_id, props.curso) && casa(a.atendente_id, props.atendente))
    .reduce((s, a) => s + a.hoje, 0)
  return { total, novos, contatados, fecharam, descartados, naoAtenderam, hoje }
})

const pct = (parte: number, todo: number) => (todo ? Math.round((parte / todo) * 100) : 0)
const taxa = computed(() => (n.value.contatados ? `${pct(n.value.fecharam, n.value.contatados)}%` : '—'))

// ---- Barras -----------------------------------------------------------------------------
const porResultado = computed<ItemBarra[]>(() => [
  { chave: 'novo', rotulo: A_CONTATAR.rotulo, valor: n.value.novos, icone: `fa-solid ${A_CONTATAR.icone}`, cor: A_CONTATAR.barra },
  ...LISTA_RESULTADOS.map(r => ({
    chave: r,
    rotulo: RESULTADOS_PROSPECCAO[r].rotulo,
    valor: somar(linhas.value.filter(l => l.ultimo_resultado === r)),
    icone: `fa-solid ${RESULTADOS_PROSPECCAO[r].icone}`,
    cor: RESULTADOS_PROSPECCAO[r].barra
  }))
])

const porInteresse = computed<ItemBarra[]>(() => {
  const niveis: (NivelInteresse | 'sem_analise')[] = ['alto', 'medio', 'baixo', 'sem_analise']
  return niveis.map(nivel => ({
    chave: nivel,
    rotulo: nivel === 'alto' ? 'Altamente interessado' : nivel === 'sem_analise' ? 'Não definido' : NIVEIS_INTERESSE[nivel].rotulo,
    valor: somar(linhas.value.filter(l => (l.interesse ?? 'sem_analise') === nivel)),
    icone: `fa-solid ${NIVEIS_INTERESSE[nivel].icone}`,
    cor: NIVEIS_INTERESSE[nivel].barra
  }))
})

// ---- Por quem ligou -------------------------------------------------------------------------
const porAtendente = computed(() => {
  const mapa = new Map<string, { id: string, nome: string, registros: number, leads: number, fechamentos: number, hoje: number }>()
  for (const a of props.atendimentos) {
    if (!casa(a.curso_id, props.curso)) continue
    const id = a.atendente_id ?? 'sem'
    const item = mapa.get(id) ?? { id, nome: props.atendentes.find(x => x.id === a.atendente_id)?.nome ?? 'Sem registro de quem', registros: 0, leads: 0, fechamentos: 0, hoje: 0 }
    item.registros += a.registros
    item.leads += a.leads
    item.fechamentos += a.fechamentos
    item.hoje += a.hoje
    mapa.set(id, item)
  }
  return [...mapa.values()].sort((a, b) => b.registros - a.registros)
})

// ---- Por curso ---------------------------------------------------------------------------------
const porCurso = computed(() => {
  const mapa = new Map<string, { id: string, nome: string, total: number, contatados: number, fecharam: number }>()
  for (const r of props.resumo) {
    if (!casa(r.atendente_id, props.atendente)) continue
    const id = r.curso_id ?? 'sem'
    const item = mapa.get(id) ?? { id, nome: props.cursos.find(c => c.id === r.curso_id)?.nome ?? (r.curso_id ? 'Curso removido' : 'Sem curso definido'), total: 0, contatados: 0, fecharam: 0 }
    item.total += r.total
    if (r.status !== 'novo') item.contatados += r.total
    if (r.status === 'convertido') item.fecharam += r.total
    mapa.set(id, item)
  }
  return [...mapa.values()].sort((a, b) => (a.id === 'sem' ? 1 : b.id === 'sem' ? -1 : b.total - a.total))
})

// ---- Detalhes recolhidos ------------------------------------------------------------------------
const CHAVE_DETALHES = 'academy-prospeccao-detalhes'
const detalhes = ref(false)
onMounted(() => {
  try { detalhes.value = localStorage.getItem(CHAVE_DETALHES) === '1' } catch { /* sem armazenamento */ }
})
function alternarDetalhes() {
  detalhes.value = !detalhes.value
  try { localStorage.setItem(CHAVE_DETALHES, detalhes.value ? '1' : '0') } catch { /* sem armazenamento */ }
}

const LINHA = 'flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500'
</script>

<template>
  <div class="space-y-3">
    <div class="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      <PainelKpi rotulo="Total de contatos" icone="fa-address-book" tom="violeta" :valor="String(n.total)" detalhe="na lista" :carregando="carregando" :erro="erro" @tentar-de-novo="emit('tentar-de-novo')" />
      <PainelKpi
        rotulo="Contatados"
        icone="fa-phone"
        tom="azul"
        :valor="String(n.contatados)"
        :detalhe="`${pct(n.contatados, n.total)}% do total${n.hoje ? ` · ${n.hoje} hoje` : ''}`"
        :carregando="carregando"
        :erro="erro"
        @tentar-de-novo="emit('tentar-de-novo')"
      />
      <PainelKpi rotulo="Fecharam" icone="fa-circle-check" tom="esmeralda" :valor="String(n.fecharam)" detalhe="matrículas" :carregando="carregando" :erro="erro" @tentar-de-novo="emit('tentar-de-novo')" />
      <PainelKpi rotulo="Taxa de fechamento" icone="fa-percent" tom="indigo" :valor="taxa" detalhe="fecharam ÷ contatados" :carregando="carregando" :erro="erro" @tentar-de-novo="emit('tentar-de-novo')" />
      <PainelKpi rotulo="Não atenderam" icone="fa-phone-slash" tom="ambar" :valor="String(n.naoAtenderam)" detalhe="no último contato" :carregando="carregando" :erro="erro" @tentar-de-novo="emit('tentar-de-novo')" />
      <PainelKpi rotulo="Sem sucesso" icone="fa-ban" tom="rosa" :valor="String(n.descartados)" detalhe="sem interesse ou perdidos" :carregando="carregando" :erro="erro" @tentar-de-novo="emit('tentar-de-novo')" />
    </div>

    <div class="flex justify-end">
      <button
        type="button"
        class="inline-flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
        :aria-expanded="detalhes"
        aria-controls="prospeccao-detalhes"
        @click="alternarDetalhes"
      >
        <i class="fa-solid fa-chart-bar text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" />
        {{ detalhes ? 'Ocultar detalhes' : 'Ver detalhes (resultado, interesse, quem ligou e curso)' }}
        <i class="fa-solid fa-chevron-down text-[10px] transition-transform" :class="{ 'rotate-180': detalhes }" aria-hidden="true" />
      </button>
    </div>

    <div v-show="detalhes" id="prospeccao-detalhes" class="grid gap-3 lg:grid-cols-2 2xl:grid-cols-4">
      <PainelCartao titulo="Por resultado" subtitulo="Último contato de cada um" icone="fa-solid fa-chart-bar">
        <PainelFormulariosBarras :itens="porResultado" :unidade="['contato', 'contatos']" :total="n.total" :limite="7" :carregando="carregando" :erro="erro" vazio="Nenhum contato ainda." @tentar-de-novo="emit('tentar-de-novo')" />
      </PainelCartao>

      <PainelCartao titulo="Interesse" subtitulo="Marcado nas ligações" icone="fa-solid fa-fire">
        <PainelFormulariosBarras :itens="porInteresse" :unidade="['contato', 'contatos']" :total="n.total" :carregando="carregando" :erro="erro" vazio="Nenhum contato ainda." @tentar-de-novo="emit('tentar-de-novo')" />
      </PainelCartao>

      <PainelCartao titulo="Por quem ligou" subtitulo="Contatos feitos, leads e fechamentos" icone="fa-solid fa-headset">
        <div v-if="carregando" class="space-y-2" aria-hidden="true">
          <div v-for="i in 3" :key="i" class="h-10 rounded-lg bg-muted motion-safe:animate-pulse" />
        </div>
        <p v-else-if="!porAtendente.length" class="py-6 text-center text-sm text-muted-foreground">Ninguém registrou contato ainda.</p>
        <ul v-else class="-mx-2 space-y-0.5">
          <li v-for="a in porAtendente" :key="a.id">
            <button
              type="button"
              :class="[LINHA, atendente === a.id ? 'bg-violet-500/10' : '']"
              :aria-pressed="atendente === a.id"
              :title="atendente === a.id ? 'Mostrar de todos' : `Mostrar só os contatos de ${a.nome}`"
              @click="emit('atendente', atendente === a.id ? '' : a.id)"
            >
              <PainelAvatar :nome="a.nome" tamanho="xs" />
              <span class="min-w-0 flex-1">
                <span class="block truncate">{{ a.nome }}</span>
                <span class="block text-xs text-muted-foreground">
                  {{ a.registros }} {{ a.registros === 1 ? 'contato' : 'contatos' }} · {{ a.leads }} {{ a.leads === 1 ? 'lead' : 'leads' }}{{ a.hoje ? ` · ${a.hoje} hoje` : '' }}
                </span>
              </span>
              <span class="shrink-0 text-right">
                <span class="block tabular-nums text-emerald-700 dark:text-emerald-300">{{ a.fechamentos }}</span>
                <span class="block text-[11px] text-muted-foreground">{{ a.fechamentos === 1 ? 'fechou' : 'fecharam' }}</span>
              </span>
            </button>
          </li>
        </ul>
      </PainelCartao>

      <PainelCartao titulo="Por curso" subtitulo="Contatos, contatados e fechamentos" icone="fa-solid fa-book-open">
        <div v-if="carregando" class="space-y-2" aria-hidden="true">
          <div v-for="i in 3" :key="i" class="h-10 rounded-lg bg-muted motion-safe:animate-pulse" />
        </div>
        <p v-else-if="!porCurso.length" class="py-6 text-center text-sm text-muted-foreground">Nenhum contato ainda.</p>
        <ul v-else class="-mx-2 space-y-0.5">
          <li v-for="c in porCurso" :key="c.id">
            <button
              type="button"
              :class="[LINHA, curso === c.id ? 'bg-violet-500/10' : '']"
              :aria-pressed="curso === c.id"
              :title="curso === c.id ? 'Mostrar todos os cursos' : `Mostrar só ${c.nome}`"
              @click="emit('curso', curso === c.id ? '' : c.id)"
            >
              <span class="min-w-0 flex-1">
                <span class="block truncate" :class="{ 'text-muted-foreground': c.id === 'sem' }">{{ c.nome }}</span>
                <span class="block text-xs text-muted-foreground">{{ c.total }} {{ c.total === 1 ? 'contato' : 'contatos' }} · {{ c.contatados }} contatados</span>
              </span>
              <span class="shrink-0 text-right">
                <span class="block tabular-nums text-emerald-700 dark:text-emerald-300">{{ c.fecharam }}</span>
                <span class="block text-[11px] text-muted-foreground">{{ c.fecharam === 1 ? 'fechou' : 'fecharam' }}</span>
              </span>
            </button>
          </li>
        </ul>
      </PainelCartao>
    </div>
  </div>
</template>
