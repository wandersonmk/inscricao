<script setup lang="ts">
import { TIPOS } from '~/constants/app'

definePageMeta({ layout: 'painel', middleware: 'equipe' })
useHead({ title: 'Dashboard' })

const supabase = useSupabase()

const periodo = ref<Periodo>('hoje')
const { atual, anterior, carregando, erro, carregar } = useMetricas(periodo)
const comparacao = computed(() => PERIODOS.find(p => p.valor === periodo.value)!.comparacao)
const descricaoPeriodo = computed(() => ({
  hoje: 'hoje',
  '7d': 'nos últimos 7 dias',
  '30d': 'nos últimos 30 dias'
}[periodo.value]))

// ---- Números -------------------------------------------------------------
const m = computed(() => atual.value)
const a = computed(() => anterior.value)

function pct(parte: number, todo: number) {
  return todo > 0 ? Math.round((parte / todo) * 100) : null
}

const conversao = computed(() => (m.value ? pct(m.value.enviaram, m.value.visitantes) : null))
const conversaoAnterior = computed(() => (a.value ? pct(a.value.enviaram, a.value.visitantes) : null))

const detalheInscritos = computed(() => {
  if (!m.value) return null
  const { matriculas, pre_matriculas: pre } = m.value
  if (!pre) return matriculas === 1 ? '1 matrícula' : `${matriculas} matrículas`
  return `${matriculas} matr. · ${pre} pré`
})

const etapasFunil = computed(() => (m.value
  ? [
      { rotulo: 'Abriram o link', valor: m.value.visitantes, icone: 'fa-eye' },
      { rotulo: 'Começaram a preencher', valor: m.value.comecaram, icone: 'fa-pen' },
      { rotulo: 'Enviaram a inscrição', valor: m.value.enviaram, icone: 'fa-paper-plane' }
    ]
  : []))

const visitantesPorDia = computed(() => m.value?.por_dia.map(d => ({ dia: d.dia, valor: d.visitantes })) ?? [])
const inscricoesPorDia = computed(() => m.value?.por_dia.map(d => ({ dia: d.dia, valor: d.inscricoes })) ?? [])

// ---- Vendas (R$, só matrícula) ----------------------------------------------
const vendasPorDia = computed(() => m.value?.vendas_por_dia ?? [])
const detalheVendido = computed(() => {
  if (!m.value) return null
  const n = m.value.confirmados
  return n === 1 ? '1 pagamento confirmado' : `${n} pagamentos confirmados`
})
const detalheReceber = computed(() => {
  if (!m.value) return null
  const n = m.value.aguardando
  return n === 1 ? '1 matrícula aguardando' : `${n} matrículas aguardando`
})

// ---- De onde vêm -----------------------------------------------------------
const ORIGENS: Record<string, { rotulo: string, icone: string }> = {
  direto: { rotulo: 'Direto (link sem origem)', icone: 'fa-solid fa-link' },
  instagram: { rotulo: 'Instagram', icone: 'fa-brands fa-instagram' },
  facebook: { rotulo: 'Facebook', icone: 'fa-brands fa-facebook' },
  whatsapp: { rotulo: 'WhatsApp', icone: 'fa-brands fa-whatsapp' },
  google: { rotulo: 'Google', icone: 'fa-brands fa-google' },
  youtube: { rotulo: 'YouTube', icone: 'fa-brands fa-youtube' },
  tiktok: { rotulo: 'TikTok', icone: 'fa-brands fa-tiktok' },
  linkedin: { rotulo: 'LinkedIn', icone: 'fa-brands fa-linkedin' },
  x: { rotulo: 'X (Twitter)', icone: 'fa-brands fa-x-twitter' }
}
function origem(nome: string) {
  return ORIGENS[nome] ?? { rotulo: nome, icone: 'fa-solid fa-globe' }
}
const maiorOrigem = computed(() => Math.max(1, ...(m.value?.origens.map(o => o.visitantes) ?? [])))
const maiorCurso = computed(() => Math.max(1, ...(m.value?.cursos.map(c => c.inscricoes) ?? [])))
const linkExemplo = ref('')

// ---- Listas: falta pagar e últimas inscrições -----------------------------
type Pendente = Pick<Inscricao, 'id' | 'nome' | 'whatsapp' | 'curso_nome' | 'valor' | 'criada_em'>
type Recente = Pick<Inscricao, 'id' | 'nome' | 'whatsapp' | 'tipo' | 'curso_nome' | 'curso_sugerido' | 'status' | 'criada_em'>

const pendentes = ref<Pendente[]>([])
const recentes = ref<Recente[]>([])
const carregandoListas = ref(true)
const erroListas = ref(false)

async function carregarListas() {
  carregandoListas.value = true
  erroListas.value = false
  const [p, r] = await Promise.all([
    supabase
      .from('academy_inscricoes')
      .select('id, nome, whatsapp, curso_nome, valor, criada_em')
      .eq('status', 'aguardando_pagamento')
      .order('criada_em', { ascending: false })
      .limit(6),
    supabase
      .from('academy_inscricoes')
      .select('id, nome, whatsapp, tipo, curso_nome, curso_sugerido, status, criada_em')
      .order('criada_em', { ascending: false })
      .limit(6)
  ])
  carregandoListas.value = false
  if (p.error || r.error) {
    erroListas.value = true
    return
  }
  pendentes.value = p.data as Pendente[]
  recentes.value = r.data as Recente[]
}

const atualizando = computed(() => carregando.value || carregandoListas.value)
function atualizarTudo() {
  carregar()
  carregarListas()
}

onMounted(() => {
  linkExemplo.value = `${location.origin}/?origem=instagram`
  atualizarTudo()
})
</script>

<template>
  <div class="space-y-5">
    <!-- Título e período -->
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold">Dashboard</h1>
        <p class="mt-1 text-sm text-muted-foreground">Como estão as inscrições {{ descricaoPeriodo }}.</p>
      </div>
      <div class="flex items-center gap-2">
        <div class="flex rounded-xl border border-border bg-card/80 p-1 shadow-sm backdrop-blur" role="group" aria-label="Período">
          <button
            v-for="p in PERIODOS"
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
          :disabled="atualizando"
          aria-label="Atualizar números"
          title="Atualizar números"
          @click="atualizarTudo"
        >
          <i class="fa-solid fa-rotate-right text-sm" :class="{ 'motion-safe:animate-spin': atualizando }" aria-hidden="true" />
        </button>
      </div>
    </div>

    <!-- Números principais -->
    <section aria-label="Números do período" class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-6">
      <PainelKpi
        rotulo="Inscritos"
        icone="fa-user-check"
        tom="violeta"
        :valor="String(m?.inscricoes ?? 0)"
        :detalhe="detalheInscritos"
        :atual="m?.inscricoes"
        :anterior="a?.inscricoes"
        :comparacao="comparacao"
        :carregando="carregando"
        :erro="erro"
        to="/painel/inscricoes"
        dica="Inscrições enviadas no período"
        @tentar-de-novo="carregar"
      />
      <PainelKpi
        rotulo="Abriram o link"
        icone="fa-eye"
        tom="azul"
        :valor="String(m?.visitantes ?? 0)"
        detalhe="pessoas diferentes"
        :atual="m?.visitantes"
        :anterior="a?.visitantes"
        :comparacao="comparacao"
        :carregando="carregando"
        :erro="erro"
        dica="Navegadores diferentes que abriram o site de inscrição"
        @tentar-de-novo="carregar"
      />
      <PainelKpi
        rotulo="Abriram e não se inscreveram"
        icone="fa-person-walking-arrow-right"
        tom="rosa"
        :valor="String(m?.sem_inscricao ?? 0)"
        :detalhe="m && m.visitantes ? `${pct(m.sem_inscricao, m.visitantes)}% de quem abriu` : null"
        :atual="m?.sem_inscricao"
        :anterior="a?.sem_inscricao"
        :comparacao="comparacao"
        inverter
        :carregando="carregando"
        :erro="erro"
        dica="Abriram o link no período e não enviaram a inscrição"
        @tentar-de-novo="carregar"
      />
      <PainelKpi
        rotulo="Conversão"
        icone="fa-percent"
        tom="indigo"
        :valor="conversao === null ? '—' : `${conversao}%`"
        :detalhe="m ? `${m.enviaram} de ${m.visitantes} se inscreveram` : null"
        :atual="conversao"
        :anterior="conversaoAnterior"
        :comparacao="comparacao"
        :carregando="carregando"
        :erro="erro"
        dica="De quem abriu o link no período, quantos enviaram a inscrição"
        @tentar-de-novo="carregar"
      />
      <PainelKpi
        rotulo="Falta pagar"
        icone="fa-hourglass-half"
        tom="ambar"
        :valor="String(m?.pendentes_total ?? 0)"
        :detalhe="m ? `${formatarMoeda(m.pendentes_valor)} no total` : null"
        :carregando="carregando"
        :erro="erro"
        to="/painel/inscricoes?status=aguardando_pagamento"
        dica="Todas as matrículas aguardando pagamento, de qualquer data"
        @tentar-de-novo="carregar"
      />
      <PainelKpi
        rotulo="Pagamentos confirmados"
        icone="fa-circle-check"
        tom="esmeralda"
        :valor="String(m?.confirmados ?? 0)"
        :detalhe="m ? formatarMoeda(m.confirmados_valor) : null"
        :atual="m?.confirmados"
        :anterior="a?.confirmados"
        :comparacao="comparacao"
        :carregando="carregando"
        :erro="erro"
        to="/painel/inscricoes?status=pagamento_confirmado"
        dica="Pagamentos confirmados pela equipe no período"
        @tentar-de-novo="carregar"
      />
    </section>

    <!-- Funil e gráficos -->
    <div class="grid gap-4 lg:grid-cols-12">
      <PainelCartao
        class="lg:col-span-5"
        titulo="Do link à inscrição"
        :subtitulo="`Quem abriu, começou e enviou ${descricaoPeriodo}`"
        icone="fa-solid fa-filter"
      >
        <div v-if="carregando" class="space-y-4">
          <div v-for="n in 3" :key="n" class="h-9 rounded-lg bg-muted motion-safe:animate-pulse" />
        </div>
        <p v-else-if="erro" class="py-6 text-center text-sm text-muted-foreground">Não carregou. Use o botão de atualizar no topo.</p>
        <template v-else-if="m">
          <PainelFunil :etapas="etapasFunil" />
          <p v-if="m.pararam_no_formulario" class="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
            <i class="fa-solid fa-circle-info mr-1" aria-hidden="true" />
            {{ m.pararam_no_formulario }} {{ m.pararam_no_formulario === 1 ? 'pessoa começou' : 'pessoas começaram' }} a preencher e não enviou.
          </p>
          <p v-if="!m.visitantes" class="mt-4 text-xs text-muted-foreground">
            A contagem de visitas começou em 02/12/2026. Os números aparecem conforme as pessoas abrem o link.
          </p>
        </template>
      </PainelCartao>

      <PainelCartao class="lg:col-span-7" titulo="Por dia" subtitulo="Passe o mouse ou toque no gráfico" icone="fa-solid fa-chart-area">
        <div v-if="carregando" class="grid gap-6 sm:grid-cols-2">
          <div v-for="n in 2" :key="n" class="h-[14rem] rounded-xl bg-muted motion-safe:animate-pulse" />
        </div>
        <p v-else-if="erro" class="py-6 text-center text-sm text-muted-foreground">Não carregou. Use o botão de atualizar no topo.</p>
        <div v-else class="grid gap-6 sm:grid-cols-2">
          <PainelGraficoDias titulo="Abriram o link" :dias="visitantesPorDia" :unidade="['pessoa', 'pessoas']" cor="violeta" />
          <PainelGraficoDias titulo="Inscrições" :dias="inscricoesPorDia" :unidade="['inscrição', 'inscrições']" cor="rosa" />
        </div>
      </PainelCartao>
    </div>

    <!-- Vendas -->
    <div class="grid gap-4 xl:grid-cols-12">
      <section aria-label="Vendas do período" class="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:col-span-4 xl:grid-cols-1 xl:grid-rows-2">
        <PainelKpi
          rotulo="Vendido"
          icone="fa-sack-dollar"
          tom="violeta"
          :valor="formatarMoeda(m?.vendas_confirmado ?? 0)"
          :detalhe="detalheVendido"
          :atual="m?.vendas_confirmado"
          :anterior="a?.vendas_confirmado"
          :comparacao="comparacao"
          :carregando="carregando"
          :erro="erro"
          to="/painel/inscricoes?status=pagamento_confirmado"
          dica="Matrículas com pagamento confirmado no período (pela data da confirmação)"
          @tentar-de-novo="carregar"
        />
        <PainelKpi
          rotulo="A receber"
          icone="fa-clock"
          tom="ambar"
          :valor="formatarMoeda(m?.vendas_aguardando ?? 0)"
          :detalhe="detalheReceber"
          :carregando="carregando"
          :erro="erro"
          to="/painel/inscricoes?status=aguardando_pagamento"
          dica="Matrículas feitas no período que ainda aguardam pagamento"
          @tentar-de-novo="carregar"
        />
      </section>

      <PainelCartao class="xl:col-span-8" titulo="Vendas por dia" subtitulo="Matrículas em R$. Passe o mouse ou toque no gráfico" icone="fa-solid fa-chart-area">
        <div v-if="carregando" class="h-[15rem] rounded-xl bg-muted motion-safe:animate-pulse" />
        <p v-else-if="erro" class="py-6 text-center text-sm text-muted-foreground">Não carregou. Use o botão de atualizar no topo.</p>
        <PainelGraficoVendas v-else :dias="vendasPorDia" data-grafico="vendas" />
      </PainelCartao>
    </div>

    <!-- Falta pagar e origem -->
    <div class="grid gap-4 lg:grid-cols-12">
      <PainelCartao
        class="lg:col-span-7"
        titulo="Falta pagar"
        subtitulo="Matrículas salvas sem pagamento confirmado"
        icone="fa-solid fa-hourglass-half"
        link="/painel/inscricoes?status=aguardando_pagamento"
        link-texto="Ver todas"
      >
        <div v-if="carregandoListas" class="space-y-2">
          <div v-for="n in 3" :key="n" class="h-14 rounded-xl bg-muted motion-safe:animate-pulse" />
        </div>
        <p v-else-if="erroListas" class="py-6 text-center text-sm text-muted-foreground">
          Não carregou.
          <button type="button" class="underline" @click="carregarListas">Tentar de novo</button>
        </p>
        <p v-else-if="!pendentes.length" class="py-6 text-center text-sm text-muted-foreground">
          <i class="fa-solid fa-circle-check mr-1 text-green-600 dark:text-green-400" aria-hidden="true" />
          Ninguém aguardando pagamento.
        </p>
        <ul v-else class="-mx-2 space-y-0.5">
          <li v-for="p in pendentes" :key="p.id" class="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-muted/60">
            <NuxtLink :to="`/painel/inscricao/${p.id}`" class="group flex min-w-0 flex-1 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
              <PainelAvatar :nome="p.nome" />
              <span class="min-w-0">
                <span class="block truncate text-sm font-medium group-hover:text-violet-700 dark:group-hover:text-violet-300">{{ p.nome }}</span>
                <span class="block truncate text-xs text-muted-foreground">
                  {{ p.curso_nome }}<template v-if="p.valor !== null"> · {{ formatarMoeda(p.valor) }}</template> · {{ formatarDataHora(p.criada_em) }}
                </span>
              </span>
            </NuxtLink>
            <PainelBotaoWhatsApp :numero="p.whatsapp" :nome="p.nome" :texto="mensagemLinkPagamento({ nome: p.nome, curso: p.curso_nome, valor: p.valor, link: linkPagarMatricula(p.id) }) || undefined" />
          </li>
        </ul>
      </PainelCartao>

      <PainelCartao class="lg:col-span-5" titulo="De onde vêm" :subtitulo="`Quem abriu o link ${descricaoPeriodo}`" icone="fa-solid fa-signs-post">
        <div v-if="carregando" class="space-y-3">
          <div v-for="n in 3" :key="n" class="h-8 rounded-lg bg-muted motion-safe:animate-pulse" />
        </div>
        <p v-else-if="erro" class="py-6 text-center text-sm text-muted-foreground">Não carregou. Use o botão de atualizar no topo.</p>
        <template v-else-if="m">
          <p v-if="!m.origens.length" class="py-4 text-center text-sm text-muted-foreground">Nenhuma visita no período.</p>
          <ul v-else class="space-y-3">
            <li v-for="o in m.origens" :key="o.origem">
              <div class="flex items-center justify-between gap-3 text-sm">
                <span class="flex min-w-0 items-center gap-2">
                  <i :class="origem(o.origem).icone" class="w-4 text-center text-muted-foreground" aria-hidden="true" />
                  <span class="truncate">{{ origem(o.origem).rotulo }}</span>
                </span>
                <span class="shrink-0 tabular-nums">
                  {{ o.visitantes }}
                  <span class="text-xs text-muted-foreground">· {{ o.inscritos }} {{ o.inscritos === 1 ? 'inscrito' : 'inscritos' }}</span>
                </span>
              </div>
              <div class="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                <div class="h-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 dark:from-violet-500 dark:to-fuchsia-400" :style="{ width: `${(o.visitantes / maiorOrigem) * 100}%` }" />
              </div>
            </li>
          </ul>
          <p class="mt-4 text-xs text-muted-foreground">
            Para saber de onde vem cada pessoa, divulgue o link com a origem no fim, por exemplo
            <span class="break-all text-foreground">{{ linkExemplo }}</span>.
          </p>
        </template>
      </PainelCartao>
    </div>

    <!-- Últimas inscrições e cursos -->
    <div class="grid gap-4 lg:grid-cols-12">
      <PainelCartao
        class="lg:col-span-7"
        titulo="Últimas inscrições"
        icone="fa-solid fa-clock-rotate-left"
        link="/painel/inscricoes"
        link-texto="Ver todas"
      >
        <div v-if="carregandoListas" class="space-y-2">
          <div v-for="n in 3" :key="n" class="h-14 rounded-xl bg-muted motion-safe:animate-pulse" />
        </div>
        <p v-else-if="erroListas" class="py-6 text-center text-sm text-muted-foreground">
          Não carregou.
          <button type="button" class="underline" @click="carregarListas">Tentar de novo</button>
        </p>
        <p v-else-if="!recentes.length" class="py-6 text-center text-sm text-muted-foreground">Nenhuma inscrição ainda.</p>
        <ul v-else class="-mx-2 space-y-0.5">
          <li v-for="r in recentes" :key="r.id" class="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-muted/60">
            <NuxtLink :to="`/painel/inscricao/${r.id}`" class="group flex min-w-0 flex-1 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
              <PainelAvatar :nome="r.nome" />
              <span class="min-w-0">
                <span class="block truncate text-sm font-medium group-hover:text-violet-700 dark:group-hover:text-violet-300">{{ r.nome }}</span>
                <span class="block truncate text-xs text-muted-foreground">
                  {{ r.curso_nome || r.curso_sugerido }} · {{ TIPOS[r.tipo] }} · {{ formatarDataHora(r.criada_em) }}
                </span>
              </span>
            </NuxtLink>
            <InscricaoStatusEtiqueta :status="r.status" class="hidden sm:inline-flex" />
            <PainelBotaoWhatsApp :numero="r.whatsapp" :nome="r.nome" />
          </li>
        </ul>
      </PainelCartao>

      <PainelCartao class="lg:col-span-5" titulo="Por curso" :subtitulo="`Inscrições ${descricaoPeriodo}`" icone="fa-solid fa-book-open" link="/painel/cursos" link-texto="Cursos">
        <div v-if="carregando" class="space-y-3">
          <div v-for="n in 3" :key="n" class="h-8 rounded-lg bg-muted motion-safe:animate-pulse" />
        </div>
        <p v-else-if="erro" class="py-6 text-center text-sm text-muted-foreground">Não carregou. Use o botão de atualizar no topo.</p>
        <template v-else-if="m">
          <p v-if="!m.cursos.length" class="py-4 text-center text-sm text-muted-foreground">Nenhuma inscrição no período.</p>
          <ul v-else class="space-y-3">
            <li v-for="c in m.cursos" :key="c.curso">
              <div class="flex items-center justify-between gap-3 text-sm">
                <span class="truncate">{{ c.curso }}</span>
                <span class="shrink-0 tabular-nums">
                  {{ c.inscricoes }}
                  <span v-if="c.confirmados" class="text-xs text-muted-foreground">· {{ c.confirmados }} {{ c.confirmados === 1 ? 'pago' : 'pagos' }}</span>
                </span>
              </div>
              <div class="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                <div class="h-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 dark:from-violet-500 dark:to-fuchsia-400" :style="{ width: `${(c.inscricoes / maiorCurso) * 100}%` }" />
              </div>
            </li>
          </ul>
        </template>
      </PainelCartao>
    </div>
  </div>
</template>
