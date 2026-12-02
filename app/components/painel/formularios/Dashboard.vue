<script setup lang="ts">
import type { ItemBarra } from './Barras.vue'
import { NIVEIS_INTERESSE, STATUS_LEAD, LISTA_STATUS_LEAD } from './Selo.vue'

// Dashboard dos formulários (academy_formularios_metricas): números, por dia,
// funil, região, origem, interesse, temas, dispositivo, horário e ranking.
// Na lista: filtro "todos ou um formulário". Na aba Métricas: fixo num só,
// com "Respostas por pergunta" (precisa dos campos do formulário).
const props = withDefaults(defineProps<{
  /** Formulário fixo (aba Métricas). Sem ele aparece o filtro de formulário. */
  formularioId?: string | null
  /** Opções do filtro de formulário (página da lista). */
  formularios?: { id: string, nome: string }[]
  /** Perguntas do formulário fixo (mostra "Respostas por pergunta"). */
  campos?: CampoFormulario[]
}>(), { formularioId: null, formularios: () => [], campos: () => [] })

const supabase = useSupabase()

// ---- Período ----------------------------------------------------------------
type PeriodoForm = 'hoje' | '7d' | '30d' | '90d'
const PERIODOS_FORM: { valor: PeriodoForm, rotulo: string, dias: number, texto: string }[] = [
  { valor: 'hoje', rotulo: 'Hoje', dias: 1, texto: 'hoje' },
  { valor: '7d', rotulo: '7 dias', dias: 7, texto: 'nos últimos 7 dias' },
  { valor: '30d', rotulo: '30 dias', dias: 30, texto: 'nos últimos 30 dias' },
  { valor: '90d', rotulo: '90 dias', dias: 90, texto: 'nos últimos 90 dias' }
]
const DIA_MS = 86_400_000
const periodo = ref<PeriodoForm>('30d')
const infoPeriodo = computed(() => PERIODOS_FORM.find(p => p.valor === periodo.value)!)

/** De meia-noite (Brasília) de N-1 dias atrás até agora. */
function faixa(dias: number) {
  const agora = new Date()
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora)
  const meiaNoite = new Date(`${hoje}T00:00:00-03:00`)
  return { inicio: new Date(meiaNoite.getTime() - (dias - 1) * DIA_MS), fim: agora }
}

// ---- Filtro de formulário --------------------------------------------------
const filtro = ref('')
const alvo = computed(() => props.formularioId || filtro.value || null)
const opcoesFormulario = computed(() => props.formularios.map(f => ({ valor: f.id, rotulo: f.nome })))
// Formulário apagado sai do filtro.
watch(() => props.formularios, (lista) => {
  if (filtro.value && !lista.some(f => f.id === filtro.value)) filtro.value = ''
})

// ---- Números ------------------------------------------------------------------
const m = ref<MetricasFormularios | null>(null)
const carregando = ref(true)
const erro = ref(false)
let pedido = 0
/** Período do último carregamento (vai também para "Respostas por pergunta"). */
const faixaAtual = ref<{ inicio: string, fim: string } | null>(null)

async function carregar() {
  const meu = ++pedido
  carregando.value = true
  erro.value = false
  const { inicio, fim } = faixa(infoPeriodo.value.dias)
  faixaAtual.value = { inicio: inicio.toISOString(), fim: fim.toISOString() }
  const { data, error } = await supabase.rpc('academy_formularios_metricas', {
    formulario: alvo.value,
    inicio: inicio.toISOString(),
    fim: fim.toISOString()
  })
  if (meu !== pedido) return
  carregando.value = false
  if (error) {
    erro.value = true
    return
  }
  m.value = data as MetricasFormularios
}
watch([periodo, alvo], carregar)
onMounted(carregar)
defineExpose({ carregar })

function pct(parte: number, todo: number) {
  return todo > 0 ? Math.round((parte / todo) * 100) : null
}
const conversao = computed(() => (m.value ? pct(m.value.respostas, m.value.visitantes) : null))
const conversaoAnterior = computed(() => (m.value ? pct(m.value.anterior.respostas, m.value.anterior.visitantes) : null))
const comparacao = 'vs. período anterior do mesmo tamanho'
const numero = (valor: number) => String(valor)

const etapasFunil = computed(() => (m.value
  ? [
      { rotulo: 'Abriram o formulário', valor: m.value.visitantes, icone: 'fa-eye' },
      { rotulo: 'Começaram a preencher', valor: m.value.inicios, icone: 'fa-pen' },
      { rotulo: 'Enviaram as respostas', valor: m.value.respostas, icone: 'fa-paper-plane' }
    ]
  : []))

const dias = computed(() => m.value?.por_dia.map(d => d.dia) ?? [])
const series = computed(() => [
  { nome: 'Visitantes', valores: m.value?.por_dia.map(d => d.visitas) ?? [], cor: 'violeta' as const },
  { nome: 'Respostas', valores: m.value?.por_dia.map(d => d.respostas) ?? [], cor: 'rosa' as const }
])

// ---- Rótulos ------------------------------------------------------------------
const UFS: Record<string, string> = {
  AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal',
  ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais',
  PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte',
  RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins'
}
const ORIGENS: Record<string, { rotulo: string, icone: string }> = {
  direto: { rotulo: 'Direto (link sem origem)', icone: 'fa-solid fa-link' },
  instagram: { rotulo: 'Instagram', icone: 'fa-brands fa-instagram' },
  facebook: { rotulo: 'Facebook', icone: 'fa-brands fa-facebook' },
  whatsapp: { rotulo: 'WhatsApp', icone: 'fa-brands fa-whatsapp' },
  google: { rotulo: 'Google', icone: 'fa-brands fa-google' },
  youtube: { rotulo: 'YouTube', icone: 'fa-brands fa-youtube' },
  tiktok: { rotulo: 'TikTok', icone: 'fa-brands fa-tiktok' },
  linkedin: { rotulo: 'LinkedIn', icone: 'fa-brands fa-linkedin' },
  x: { rotulo: 'X (Twitter)', icone: 'fa-brands fa-twitter' }
}
const DISPOSITIVOS: Record<string, { rotulo: string, icone: string }> = {
  celular: { rotulo: 'Celular', icone: 'fa-solid fa-mobile-screen' },
  computador: { rotulo: 'Computador', icone: 'fa-solid fa-desktop' },
  tablet: { rotulo: 'Tablet', icone: 'fa-solid fa-tablet-screen-button' },
  desconhecido: { rotulo: 'Não identificado', icone: 'fa-solid fa-circle-question' }
}

const itensUf = computed<ItemBarra[]>(() => (m.value?.por_uf ?? []).map(u => ({
  chave: u.uf,
  rotulo: UFS[u.uf] ? `${u.uf} · ${UFS[u.uf]}` : u.uf,
  valor: u.total
})))
const itensCidade = computed<ItemBarra[]>(() => (m.value?.por_cidade ?? []).map(c => ({
  chave: `${c.cidade}-${c.uf ?? ''}`,
  rotulo: c.uf ? `${c.cidade} - ${c.uf}` : c.cidade,
  valor: c.total,
  icone: 'fa-solid fa-location-dot'
})))
const itensOrigem = computed<ItemBarra[]>(() => (m.value?.por_origem ?? []).map(o => ({
  chave: o.origem,
  rotulo: ORIGENS[o.origem]?.rotulo ?? o.origem,
  icone: ORIGENS[o.origem]?.icone ?? 'fa-solid fa-globe',
  valor: o.respostas,
  detalhe: ` · ${o.visitas} ${o.visitas === 1 ? 'visita' : 'visitas'}`
})))
const itensDispositivo = computed<ItemBarra[]>(() => (m.value?.por_dispositivo ?? []).map(d => ({
  chave: d.dispositivo,
  rotulo: DISPOSITIVOS[d.dispositivo]?.rotulo ?? d.dispositivo,
  icone: DISPOSITIVOS[d.dispositivo]?.icone ?? 'fa-solid fa-circle-question',
  valor: d.total
})))
const itensInteresse = computed<ItemBarra[]>(() => {
  const i = m.value?.interesse ?? {}
  return (['alto', 'medio', 'baixo', 'sem_analise'] as const)
    .map(nivel => ({
      chave: nivel,
      rotulo: NIVEIS_INTERESSE[nivel].rotulo,
      icone: `fa-solid ${NIVEIS_INTERESSE[nivel].icone}`,
      valor: i[nivel] ?? 0,
      cor: NIVEIS_INTERESSE[nivel].barra
    }))
    .filter(item => item.valor > 0)
})
const itensTemas = computed<ItemBarra[]>(() => (m.value?.temas ?? []).map(t => ({
  chave: t.tema,
  rotulo: t.tema.charAt(0).toUpperCase() + t.tema.slice(1),
  valor: t.total,
  icone: 'fa-solid fa-tag'
})))
const statusLeads = computed(() => LISTA_STATUS_LEAD
  .map(s => ({ status: s, ...STATUS_LEAD[s], total: m.value?.por_status[s] ?? 0 }))
  .filter(s => s.total > 0))

const ranking = computed(() => [...(m.value?.por_formulario ?? [])]
  .sort((a, b) => b.respostas - a.respostas || b.visitantes - a.visitantes || a.nome.localeCompare(b.nome))
  .slice(0, 10))
const maiorRanking = computed(() => Math.max(1, ...ranking.value.map(r => r.respostas)))
const mostrarRanking = computed(() => !alvo.value)
</script>

<template>
  <section class="space-y-4" aria-label="Desempenho dos formulários">
    <!-- Filtros -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="min-w-0">
        <h2 class="text-[15px] font-medium">Desempenho</h2>
        <p class="mt-0.5 text-xs text-muted-foreground">Visitas, respostas e interesse {{ infoPeriodo.texto }} (horário de Brasília).</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <AppSelect
          v-if="!formularioId && formularios.length"
          v-model="filtro"
          class="w-full sm:w-64"
          :opcoes="opcoesFormulario"
          placeholder="Todos os formulários"
          permitir-vazio
          aria-label="Formulário"
        />
        <div class="flex rounded-xl border border-border bg-card/80 p-1 shadow-sm backdrop-blur" role="group" aria-label="Período">
          <button
            v-for="p in PERIODOS_FORM"
            :key="p.valor"
            type="button"
            class="h-8 rounded-lg px-3 text-sm font-normal transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            :class="periodo === p.valor
              ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-[0_6px_14px_-8px_rgb(124_58_237/0.9)]'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'"
            :aria-pressed="periodo === p.valor"
            @click="periodo = p.valor"
          >
            {{ p.rotulo }}
          </button>
        </div>
        <button
          type="button"
          class="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-card/80 text-muted-foreground shadow-sm backdrop-blur transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-60"
          :disabled="carregando"
          aria-label="Atualizar números"
          title="Atualizar números"
          @click="carregar"
        >
          <i class="fa-solid fa-rotate-right text-sm" :class="{ 'motion-safe:animate-spin': carregando }" aria-hidden="true" />
        </button>
        <!-- Ações da página na mesma linha dos filtros (ex.: "Novo formulário"). -->
        <slot name="acoes" />
      </div>
    </div>

    <!-- Números principais -->
    <div class="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-5">
      <PainelKpi
        rotulo="Abriram o formulário"
        icone="fa-eye"
        tom="azul"
        :valor="String(m?.visitantes ?? 0)"
        detalhe="pessoas diferentes"
        :atual="m?.visitantes"
        :anterior="m?.anterior.visitantes"
        :comparacao="comparacao"
        :carregando="carregando"
        :erro="erro"
        dica="Navegadores diferentes que abriram o link no período"
        @tentar-de-novo="carregar"
      />
      <PainelKpi
        rotulo="Começaram a preencher"
        icone="fa-pen"
        tom="indigo"
        :valor="String(m?.inicios ?? 0)"
        :detalhe="m && m.visitantes ? `${pct(m.inicios, m.visitantes)}% de quem abriu` : null"
        :carregando="carregando"
        :erro="erro"
        dica="Tocaram em algum campo do formulário"
        @tentar-de-novo="carregar"
      />
      <PainelKpi
        rotulo="Respostas"
        icone="fa-inbox"
        tom="violeta"
        :valor="String(m?.respostas ?? 0)"
        detalhe="leads novos"
        :atual="m?.respostas"
        :anterior="m?.anterior.respostas"
        :comparacao="comparacao"
        :carregando="carregando"
        :erro="erro"
        dica="Formulários enviados no período"
        @tentar-de-novo="carregar"
      />
      <PainelKpi
        rotulo="Conversão"
        icone="fa-percent"
        tom="esmeralda"
        :valor="conversao === null ? '—' : `${conversao}%`"
        :detalhe="m ? `${m.respostas} de ${m.visitantes} responderam` : null"
        :atual="conversao"
        :anterior="conversaoAnterior"
        :comparacao="comparacao"
        :carregando="carregando"
        :erro="erro"
        dica="De quem abriu o formulário, quantos enviaram"
        @tentar-de-novo="carregar"
      />
      <PainelKpi
        class="col-span-2 md:col-span-1"
        rotulo="Interesse médio (IA)"
        icone="fa-fire"
        tom="ambar"
        :valor="m?.pontuacao_media == null ? '—' : `${m.pontuacao_media}/100`"
        :detalhe="m ? (m.analisadas ? `${m.analisadas} de ${m.respostas} analisadas` : 'nenhuma analisada ainda') : null"
        :carregando="carregando"
        :erro="erro"
        dica="Nota média de interesse que a IA deu aos leads do período (0 a 100)"
        @tentar-de-novo="carregar"
      />
    </div>

    <!-- Por dia e funil -->
    <div class="grid gap-4 xl:grid-cols-3">
      <PainelCartao class="xl:col-span-2" titulo="Por dia" subtitulo="Visitantes e respostas. Passe o mouse ou toque no gráfico" icone="fa-solid fa-chart-area">
        <div v-if="carregando" class="h-[14rem] rounded-xl bg-muted motion-safe:animate-pulse" />
        <p v-else-if="erro" class="py-6 text-center text-sm text-muted-foreground">Não carregou. Use o botão de atualizar no topo.</p>
        <PainelGraficoOnda
          v-else
          titulo="Visitantes e respostas por dia"
          :dias="dias"
          :series="series"
          :formatar="numero"
          inteiro
          :altura="190"
          vazio="Nenhuma visita no período"
        />
      </PainelCartao>

      <PainelCartao titulo="Do link à resposta" subtitulo="Quem abriu, começou e enviou" icone="fa-solid fa-filter">
        <div v-if="carregando" class="space-y-4">
          <div v-for="n in 3" :key="n" class="h-9 rounded-lg bg-muted motion-safe:animate-pulse" />
        </div>
        <p v-else-if="erro" class="py-6 text-center text-sm text-muted-foreground">Não carregou. Use o botão de atualizar no topo.</p>
        <template v-else-if="m">
          <PainelFunil :etapas="etapasFunil" />
          <div v-if="statusLeads.length" class="mt-5 border-t border-border pt-4">
            <p class="text-xs text-muted-foreground">Situação dos leads do período</p>
            <ul class="mt-2 flex flex-wrap gap-1.5">
              <li
                v-for="s in statusLeads"
                :key="s.status"
                class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px]"
                :class="s.classe"
              >
                <i class="fa-solid text-[10px]" :class="s.icone" aria-hidden="true" />
                {{ s.rotulo }} <span class="tabular-nums">{{ s.total }}</span>
              </li>
            </ul>
          </div>
        </template>
      </PainelCartao>
    </div>

    <!-- Região e origem -->
    <div class="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
      <PainelCartao titulo="Estados" subtitulo="Pela cidade escrita, pelo DDD ou pela conexão" icone="fa-solid fa-map-location-dot">
        <PainelFormulariosBarras
          :itens="itensUf"
          :unidade="['resposta', 'respostas']"
          :total="m?.respostas"
          vazio="Nenhuma resposta com região no período."
          :carregando="carregando"
          :erro="erro"
          @tentar-de-novo="carregar"
        />
      </PainelCartao>
      <PainelCartao titulo="Cidades" subtitulo="As 10 com mais respostas" icone="fa-solid fa-city">
        <PainelFormulariosBarras
          :itens="itensCidade"
          :unidade="['resposta', 'respostas']"
          :total="m?.respostas"
          :limite="10"
          vazio="Nenhuma resposta com cidade no período."
          :carregando="carregando"
          :erro="erro"
          @tentar-de-novo="carregar"
        />
      </PainelCartao>
      <PainelCartao titulo="De onde vêm" subtitulo="Respostas e visitas por origem do link" icone="fa-solid fa-signs-post">
        <PainelFormulariosBarras
          :itens="itensOrigem"
          :unidade="['resposta', 'respostas']"
          vazio="Nenhuma visita no período."
          :carregando="carregando"
          :erro="erro"
          @tentar-de-novo="carregar"
        />
        <p v-if="!carregando && !erro" class="mt-4 text-xs text-muted-foreground">
          Para saber a origem, divulgue o link com <span class="text-foreground">?origem=instagram</span> (ou whatsapp, facebook...) no fim.
        </p>
      </PainelCartao>
    </div>

    <!-- Interesse, temas e dispositivo -->
    <div class="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
      <PainelCartao titulo="Nível de interesse" subtitulo="Classificação da IA para cada lead" icone="fa-solid fa-fire">
        <PainelFormulariosBarras
          :itens="itensInteresse"
          :unidade="['lead', 'leads']"
          :total="m?.respostas"
          vazio="Nenhuma resposta no período."
          :carregando="carregando"
          :erro="erro"
          @tentar-de-novo="carregar"
        />
        <p v-if="m && !carregando && m.respostas > m.analisadas" class="mt-4 text-xs text-muted-foreground">
          <i class="fa-solid fa-wand-magic-sparkles mr-1 text-violet-600 dark:text-violet-300" aria-hidden="true" />
          {{ m.respostas - m.analisadas }} sem análise. Use "Analisar com IA" na aba Respostas do formulário.
        </p>
      </PainelCartao>
      <PainelCartao titulo="Temas mais citados" subtitulo="Assuntos que a IA encontrou nas respostas" icone="fa-solid fa-tags">
        <PainelFormulariosBarras
          :itens="itensTemas"
          :unidade="['lead', 'leads']"
          vazio="Os temas aparecem depois que a IA analisa as respostas."
          :carregando="carregando"
          :erro="erro"
          @tentar-de-novo="carregar"
        />
      </PainelCartao>
      <PainelCartao titulo="Dispositivo" subtitulo="Por onde as pessoas responderam" icone="fa-solid fa-mobile-screen">
        <PainelFormulariosBarras
          :itens="itensDispositivo"
          :unidade="['resposta', 'respostas']"
          :total="m?.respostas"
          vazio="Nenhuma resposta no período."
          :carregando="carregando"
          :erro="erro"
          @tentar-de-novo="carregar"
        />
      </PainelCartao>
    </div>

    <!-- Horário e ranking -->
    <div class="grid gap-4 xl:grid-cols-3">
      <PainelCartao :class="mostrarRanking ? '' : 'xl:col-span-3'" titulo="Horário das respostas" subtitulo="Hora do dia em que enviaram (Brasília)" icone="fa-solid fa-clock">
        <PainelFormulariosHoras :horas="m?.por_hora ?? []" :carregando="carregando" :erro="erro" @tentar-de-novo="carregar" />
      </PainelCartao>

      <PainelCartao v-if="mostrarRanking" class="xl:col-span-2" titulo="Ranking dos formulários" subtitulo="Os que mais trouxeram respostas no período" icone="fa-solid fa-ranking-star">
        <div v-if="carregando" class="space-y-2">
          <div v-for="n in 3" :key="n" class="h-10 rounded-lg bg-muted motion-safe:animate-pulse" />
        </div>
        <p v-else-if="erro" class="py-6 text-center text-sm text-muted-foreground">Não carregou. Use o botão de atualizar no topo.</p>
        <p v-else-if="!ranking.length" class="py-6 text-center text-sm text-muted-foreground">Nenhum formulário ainda.</p>
        <div v-else class="-mx-1 overflow-x-auto">
          <table class="w-full min-w-[32rem] text-left text-sm">
            <thead class="text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr class="border-b border-border">
                <th scope="col" class="w-8 px-1 pb-2 font-normal">#</th>
                <th scope="col" class="px-2 pb-2 font-normal">Formulário</th>
                <th scope="col" class="px-2 pb-2 text-right font-normal">Visitantes</th>
                <th scope="col" class="px-2 pb-2 text-right font-normal">Respostas</th>
                <th scope="col" class="px-2 pb-2 text-right font-normal">Conversão</th>
                <th scope="col" class="hidden w-40 px-2 pb-2 font-normal sm:table-cell"><span class="sr-only">Barra</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr v-for="(r, i) in ranking" :key="r.id" class="group">
                <td class="px-1 py-2.5 tabular-nums text-muted-foreground">{{ i + 1 }}</td>
                <td class="max-w-[16rem] px-2 py-2.5">
                  <NuxtLink :to="`/painel/formularios/${r.id}`" class="block truncate rounded transition-colors hover:text-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:text-violet-300">
                    {{ r.nome }}
                  </NuxtLink>
                  <span class="block truncate text-xs text-muted-foreground">/f/{{ r.codigo }}</span>
                </td>
                <td class="px-2 py-2.5 text-right tabular-nums">{{ r.visitantes }}</td>
                <td class="px-2 py-2.5 text-right tabular-nums">{{ r.respostas }}</td>
                <td class="px-2 py-2.5 text-right tabular-nums text-muted-foreground">{{ pct(r.respostas, r.visitantes) === null ? '—' : `${pct(r.respostas, r.visitantes)}%` }}</td>
                <td class="hidden px-2 py-2.5 sm:table-cell" aria-hidden="true">
                  <div class="h-2 overflow-hidden rounded-full bg-muted">
                    <div class="h-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 dark:from-violet-500 dark:to-fuchsia-400" :style="{ width: `${(r.respostas / maiorRanking) * 100}%` }" />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </PainelCartao>
    </div>

    <!-- Respostas por pergunta (aba Métricas de um formulário) -->
    <PainelFormulariosPorPergunta
      v-if="formularioId && campos.length && faixaAtual"
      :formulario-id="formularioId"
      :campos="campos"
      :inicio="faixaAtual.inicio"
      :fim="faixaAtual.fim"
    />
  </section>
</template>
