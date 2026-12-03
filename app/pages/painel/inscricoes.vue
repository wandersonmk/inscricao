<script setup lang="ts">
import { STATUS, STATUS_DO_TIPO, TIPOS } from '~/constants/app'

definePageMeta({ layout: 'painel', middleware: 'equipe' })
useHead({ title: 'Inscrições' })

type Linha = Pick<Inscricao, 'id' | 'criada_em' | 'nome' | 'whatsapp' | 'tipo' | 'curso_nome' | 'curso_sugerido' | 'status' | 'valor'>

/** Matrícula aguardando pagamento: mensagem com o link de pagamento, oferecida na janela de envio. */
function mensagemDaLinha(l: Linha): string | undefined {
  if (l.tipo !== 'matricula' || l.status !== 'aguardando_pagamento') return undefined
  return mensagemLinkPagamento({ nome: l.nome, curso: l.curso_nome, valor: l.valor, link: linkPagarMatricula(l.id) }) || undefined
}

const POR_PAGINA = 50
/** Filtro de curso para as sugestões feitas em "Outro curso". */
const SUGESTOES = 'sugestoes'

const supabase = useSupabase()
const rota = useRoute()

// Dá para abrir já filtrado, ex.: /painel/inscricoes?status=aguardando_pagamento (cartões do dashboard).
function filtroDaUrl(nome: string, validos: string[]) {
  const valor = rota.query[nome]
  return typeof valor === 'string' && validos.includes(valor) ? valor : ''
}

const busca = ref('')
const filtroTipo = ref(filtroDaUrl('tipo', Object.keys(TIPOS)))
// /painel/inscricoes?curso=<id> (vem da página Turmas).
const filtroCurso = ref(typeof rota.query.curso === 'string' && /^[0-9a-f-]{36}$/i.test(rota.query.curso) ? rota.query.curso : '')
const filtroStatus = ref(filtroDaUrl('status', Object.keys(STATUS)))
/** Só as matrículas aguardando pagamento há mais de 1 dia (/painel/inscricoes?atencao=1). */
const soParados = ref(rota.query.atencao === '1')
const parados = usePagamentosParados()

const linhas = ref<Linha[]>([])
const total = ref(0)
const carregando = ref(true)
const carregandoMais = ref(false)
const erro = ref('')
const cursos = ref<Pick<Curso, 'id' | 'nome'>[]>([])

const opcoesTipo = Object.entries(TIPOS).map(([valor, rotulo]) => ({ valor, rotulo }))
const opcoesStatus = computed(() =>
  Object.entries(STATUS)
    .filter(([valor]) => !filtroTipo.value || STATUS_DO_TIPO[filtroTipo.value as TipoInscricao].includes(valor as StatusInscricao))
    .map(([valor, s]) => ({ valor, rotulo: s.rotulo }))
)
const opcoesCurso = computed(() => [
  ...cursos.value.map(curso => ({ valor: curso.id, rotulo: curso.nome })),
  { valor: SUGESTOES, rotulo: 'Sugestões ("Outro curso")' }
])

const temFiltro = computed(() => !!(busca.value.trim() || filtroTipo.value || filtroCurso.value || filtroStatus.value || soParados.value))

// Status que não existe no tipo escolhido sai do filtro.
watch(filtroTipo, (tipo) => {
  if (tipo && filtroStatus.value && !STATUS_DO_TIPO[tipo as TipoInscricao].includes(filtroStatus.value as StatusInscricao)) {
    filtroStatus.value = ''
  }
})

/**
 * Aplica a busca e os filtros da tela numa consulta (listar, contar ou apagar):
 * assim o "apagar com estes filtros" pega exatamente o que a lista mostra.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- serve para select e delete do supabase-js
function comFiltros<Q>(base: Q): Q {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q = base as any
  if (soParados.value) q = q.eq('tipo', 'matricula').eq('status', 'aguardando_pagamento').lt('criada_em', limitePagamentoParado())
  if (filtroTipo.value) q = q.eq('tipo', filtroTipo.value)
  if (filtroStatus.value) q = q.eq('status', filtroStatus.value)
  if (filtroCurso.value === SUGESTOES) q = q.not('curso_sugerido', 'is', null)
  else if (filtroCurso.value) q = q.eq('curso_id', filtroCurso.value)

  // Só números (e espaços, parênteses, traço): procura no WhatsApp. Senão, no nome.
  const termo = busca.value.trim()
  const digitos = somenteDigitos(termo)
  if (digitos.length >= 3 && /^[\d\s()+-]+$/.test(termo)) q = q.like('whatsapp', `%${digitos}%`)
  else if (termo) q = q.ilike('nome', `%${termo.replace(/[%_]/g, '')}%`)
  return q as Q
}

let pedido = 0
async function carregar(maisLinhas = false) {
  const meu = ++pedido
  erro.value = ''
  if (maisLinhas) carregandoMais.value = true
  else carregando.value = true
  if (!maisLinhas) selecionados.value = new Set()

  const inicio = maisLinhas ? linhas.value.length : 0
  const consulta = comFiltros(supabase
    .from('academy_inscricoes')
    .select('id, criada_em, nome, whatsapp, tipo, curso_nome, curso_sugerido, status, valor', { count: 'exact' }))
    .order('criada_em', { ascending: false })
    .range(inicio, inicio + POR_PAGINA - 1)

  const { data, error, count } = await consulta
  if (meu !== pedido) return // chegou resposta de um filtro antigo

  carregando.value = false
  carregandoMais.value = false
  if (error) {
    erro.value = 'Não foi possível carregar as inscrições. Tente de novo.'
    return
  }
  linhas.value = maisLinhas ? [...linhas.value, ...(data as Linha[])] : (data as Linha[])
  total.value = count ?? linhas.value.length
  // A lista mudou (pagou, apagou...): o selo do menu e o aviso contam de novo.
  void parados.atualizar()
}

let espera: ReturnType<typeof setTimeout> | undefined
watch(busca, () => {
  clearTimeout(espera)
  espera = setTimeout(() => carregar(), 300)
})
watch([filtroTipo, filtroCurso, filtroStatus, soParados], () => carregar())

function limparFiltros() {
  busca.value = ''
  filtroTipo.value = ''
  filtroCurso.value = ''
  filtroStatus.value = ''
  soParados.value = false
}

/** Mostra só quem parou no pagamento (os outros filtros saem). */
function verParados() {
  busca.value = ''
  filtroTipo.value = ''
  filtroCurso.value = ''
  filtroStatus.value = ''
  soParados.value = true
}

function cursoDaLinha(linha: Linha) {
  return linha.curso_nome || linha.curso_sugerido || '—'
}

/** "02/12/2026, 17:02" em duas partes (data em cima, hora embaixo). */
function dataEHora(iso: string) {
  const [data, hora] = formatarDataHora(iso).split(', ')
  return { data: data ?? '', hora: hora ?? '' }
}

// ---- Seleção e apagar ---------------------------------------------------------
const selecionados = ref(new Set<string>())
const todasMarcadas = computed(() => linhas.value.length > 0 && linhas.value.every(l => selecionados.value.has(l.id)))
const algumasMarcadas = computed(() => selecionados.value.size > 0 && !todasMarcadas.value)

function marcar(id: string, marcado: boolean) {
  const novo = new Set(selecionados.value)
  if (marcado) novo.add(id)
  else novo.delete(id)
  selecionados.value = novo
}
function marcarTodas(marcado: boolean) {
  selecionados.value = marcado ? new Set(linhas.value.map(l => l.id)) : new Set()
}

/** O que vai ser apagado: uma linha, as marcadas ou tudo que os filtros mostram. */
const apagar = ref<{ modo: 'uma' | 'selecionadas' | 'filtros', quantas: number, pagas: number, linha?: Linha } | null>(null)

/** Lixeira da linha (ao lado do WhatsApp). */
function pedirApagarUma(linha: Linha) {
  erroApagar.value = ''
  avisoApagado.value = ''
  apagar.value = { modo: 'uma', quantas: 1, pagas: linha.status === 'pagamento_confirmado' ? 1 : 0, linha }
}
const apagarAberto = computed({
  get: () => apagar.value !== null,
  set: (aberto) => { if (!aberto && !apagando.value) apagar.value = null }
})
const apagando = ref(false)
const erroApagar = ref('')
const avisoApagado = ref('')

async function pedirApagar(modo: 'selecionadas' | 'filtros') {
  erroApagar.value = ''
  avisoApagado.value = ''
  if (modo === 'selecionadas') {
    const ids = [...selecionados.value]
    const pagas = linhas.value.filter(l => selecionados.value.has(l.id) && l.status === 'pagamento_confirmado').length
    apagar.value = { modo, quantas: ids.length, pagas }
    return
  }
  // Pelos filtros: conta no banco (pode ter mais do que a tela carregou).
  const [{ count: quantas }, { count: pagas }] = await Promise.all([
    comFiltros(supabase.from('academy_inscricoes').select('id', { count: 'exact', head: true })),
    comFiltros(supabase.from('academy_inscricoes').select('id', { count: 'exact', head: true })).eq('status', 'pagamento_confirmado')
  ])
  apagar.value = { modo, quantas: quantas ?? 0, pagas: filtroStatus.value && filtroStatus.value !== 'pagamento_confirmado' ? 0 : (pagas ?? 0) }
}

async function confirmarApagar() {
  if (!apagar.value) return
  apagando.value = true
  erroApagar.value = ''
  let apagadas = 0
  let falhou = false
  if (apagar.value.modo === 'uma' || apagar.value.modo === 'selecionadas') {
    const ids = apagar.value.modo === 'uma' ? [apagar.value.linha!.id] : [...selecionados.value]
    for (let i = 0; i < ids.length; i += 100) {
      const { error, count } = await supabase.from('academy_inscricoes').delete({ count: 'exact' }).in('id', ids.slice(i, i + 100))
      if (error) { falhou = true; break }
      apagadas += count ?? 0
    }
  } else {
    // Sem filtro nenhum não apaga (o botão nem aparece), por segurança.
    if (!temFiltro.value) { apagando.value = false; return }
    const { error, count } = await comFiltros(supabase.from('academy_inscricoes').delete({ count: 'exact' }))
    if (error) falhou = true
    apagadas = count ?? 0
  }
  apagando.value = false
  if (falhou) {
    erroApagar.value = apagadas
      ? `Apagamos ${apagadas}, mas o resto falhou. Tente de novo.`
      : 'Não foi possível apagar. Tente de novo.'
    await carregar()
    return
  }
  apagar.value = null
  avisoApagado.value = apagadas === 1 ? '1 inscrição apagada.' : `${apagadas} inscrições apagadas.`
  setTimeout(() => { avisoApagado.value = '' }, 4000)
  await carregar()
}

const ICONE_TIPO: Record<TipoInscricao, string> = {
  matricula: 'fa-graduation-cap',
  pre_matricula: 'fa-hand'
}

onMounted(async () => {
  const [{ data }] = await Promise.all([
    supabase.from('academy_cursos').select('id, nome').order('nome'),
    carregar()
  ])
  cursos.value = data ?? []
})
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold">Inscrições</h1>
        <p class="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
          <template v-if="carregando">Carregando...</template>
          <template v-else>
            <span class="inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-2 text-xs font-medium tabular-nums text-white">{{ total }}</span>
            {{ total === 1 ? 'inscrição' : 'inscrições' }}{{ temFiltro ? ' com esses filtros' : '' }}
          </template>
        </p>
      </div>
    </div>

    <!-- Atenção: chegaram ao pagamento e não pagaram há mais de 1 dia -->
    <div
      v-if="parados.total.value > 0"
      role="status"
      class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-red-500/30 bg-red-500/[0.06] px-4 py-3 text-sm"
    >
      <span class="inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-red-600 px-2 text-xs font-medium tabular-nums text-white">{{ parados.total.value }}</span>
      <p class="min-w-0 flex-1 text-red-800 dark:text-red-200">
        {{ parados.total.value === 1 ? 'matrícula está' : 'matrículas estão' }} aguardando pagamento há mais de 1 dia. Vale chamar no WhatsApp.
      </p>
      <AppButton v-if="!soParados" variant="outline" size="sm" class="bg-card" @click="verParados">
        <i class="fa-solid fa-filter text-xs text-red-600 dark:text-red-300" aria-hidden="true" /> Ver só essas
      </AppButton>
      <AppButton v-else variant="ghost" size="sm" @click="soParados = false">
        <i class="fa-solid fa-xmark text-xs" aria-hidden="true" /> Ver todas
      </AppButton>
    </div>

    <!-- Busca e filtros -->
    <div class="cartao-painel grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]">
      <div class="relative sm:col-span-2 lg:col-span-1">
        <i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" />
        <input
          v-model="busca"
          type="search"
          placeholder="Buscar por nome ou WhatsApp"
          aria-label="Buscar por nome ou WhatsApp"
          class="h-11 w-full rounded-lg border border-border bg-secondary pl-9 pr-3 text-sm placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
        >
      </div>
      <AppSelect v-model="filtroTipo" :opcoes="opcoesTipo" placeholder="Todos os tipos" permitir-vazio aria-label="Tipo" />
      <AppSelect v-model="filtroCurso" :opcoes="opcoesCurso" placeholder="Todos os cursos" permitir-vazio aria-label="Curso" />
      <AppSelect v-model="filtroStatus" :opcoes="opcoesStatus" placeholder="Todos os status" permitir-vazio aria-label="Status" />
      <AppButton v-if="temFiltro" variant="ghost" class="h-11" @click="limparFiltros">
        <i class="fa-solid fa-xmark text-xs" aria-hidden="true" /> Limpar
      </AppButton>
    </div>

    <p v-if="erro" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
      {{ erro }}
      <button type="button" class="ml-2 underline" @click="carregar()">Tentar de novo</button>
    </p>

    <!-- Apagar: as marcadas ou tudo que os filtros mostram -->
    <div
      v-if="!carregando && (selecionados.size || (temFiltro && total))"
      class="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card/80 px-3 py-2 text-sm"
    >
      <span v-if="selecionados.size" class="text-foreground">
        <span class="tabular-nums">{{ selecionados.size }}</span> {{ selecionados.size === 1 ? 'marcada' : 'marcadas' }}
      </span>
      <AppButton v-if="selecionados.size" variant="ghost" size="sm" class="!text-red-600 hover:!bg-red-500/10 dark:!text-red-400" @click="pedirApagar('selecionadas')">
        <i class="fa-regular fa-trash-can text-xs" aria-hidden="true" /> Apagar marcadas
      </AppButton>
      <AppButton v-if="selecionados.size" variant="ghost" size="sm" @click="marcarTodas(false)">Desmarcar</AppButton>
      <span v-if="selecionados.size && temFiltro" class="mx-1 h-4 w-px bg-border" aria-hidden="true" />
      <AppButton v-if="temFiltro && total" variant="ghost" size="sm" class="!text-red-600 hover:!bg-red-500/10 dark:!text-red-400" @click="pedirApagar('filtros')">
        <i class="fa-solid fa-filter-circle-xmark text-xs" aria-hidden="true" /> Apagar as {{ total }} destes filtros
      </AppButton>
    </div>
    <p v-if="avisoApagado" role="status" class="rounded-xl bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-800 dark:text-emerald-200">
      <i class="fa-solid fa-check mr-1 text-xs" aria-hidden="true" /> {{ avisoApagado }}
    </p>

    <!-- Carregando -->
    <div v-if="carregando" class="cartao-painel divide-y divide-border overflow-hidden">
      <div v-for="n in 6" :key="n" class="flex items-center gap-3 px-4 py-3.5">
        <div class="h-10 w-10 shrink-0 rounded-full bg-muted motion-safe:animate-pulse" />
        <div class="flex-1 space-y-2">
          <div class="h-3 w-1/3 rounded bg-muted motion-safe:animate-pulse" />
          <div class="h-3 w-1/4 rounded bg-muted motion-safe:animate-pulse" />
        </div>
      </div>
    </div>

    <!-- Vazio -->
    <div v-else-if="!linhas.length && !erro" class="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
      <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-violet-600 dark:text-violet-300">
        <i class="fa-regular fa-folder-open text-xl" aria-hidden="true" />
      </span>
      <p class="mt-4 text-sm text-muted-foreground">
        {{ temFiltro ? 'Nenhuma inscrição com esses filtros.' : 'Nenhuma inscrição ainda. Elas aparecem aqui assim que alguém envia um dos formulários.' }}
      </p>
    </div>

    <template v-else-if="linhas.length">
      <!-- Tabela (computador grande) -->
      <div class="cartao-painel hidden overflow-hidden xl:block">
        <table class="w-full text-left text-sm">
          <thead class="border-b border-border bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
            <tr>
              <th class="w-px py-3 pl-4 pr-1">
                <input
                  type="checkbox"
                  class="caixa"
                  :checked="todasMarcadas"
                  :indeterminate="algumasMarcadas"
                  aria-label="Marcar todas da lista"
                  @change="marcarTodas(($event.target as HTMLInputElement).checked)"
                >
              </th>
              <th class="px-4 py-3 font-normal">Data</th>
              <th class="px-4 py-3 font-normal">Nome e WhatsApp</th>
              <th class="px-4 py-3 font-normal">Tipo</th>
              <th class="px-4 py-3 font-normal">Curso ou sugestão</th>
              <th class="px-4 py-3 font-normal">Status</th>
              <th class="w-px px-4 py-3"><span class="sr-only">Conversar</span></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border">
            <tr
              v-for="linha in linhas"
              :key="linha.id"
              class="group cursor-pointer transition-colors hover:bg-violet-50/60 dark:hover:bg-violet-500/[0.06]"
              :class="{ 'bg-violet-50/70 dark:bg-violet-500/[0.08]': selecionados.has(linha.id) }"
              @click="navigateTo(`/painel/inscricao/${linha.id}`)"
            >
              <td class="py-3 pl-4 pr-1" @click.stop>
                <input
                  type="checkbox"
                  class="caixa transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
                  :class="selecionados.size ? 'opacity-100' : 'opacity-0'"
                  :checked="selecionados.has(linha.id)"
                  :aria-label="`Marcar ${linha.nome}`"
                  @change="marcar(linha.id, ($event.target as HTMLInputElement).checked)"
                >
              </td>
              <td class="whitespace-nowrap px-4 py-3">
                <span class="block">{{ dataEHora(linha.criada_em).data }}</span>
                <span class="block text-xs text-muted-foreground">{{ dataEHora(linha.criada_em).hora }}</span>
              </td>
              <td class="px-4 py-3">
                <div class="flex items-center gap-3">
                  <PainelAvatar :nome="linha.nome" />
                  <div class="min-w-0">
                    <NuxtLink
                      :to="`/painel/inscricao/${linha.id}`"
                      class="font-medium transition-colors group-hover:text-violet-700 dark:group-hover:text-violet-300"
                      @click.stop
                    >{{ linha.nome }}</NuxtLink>
                    <p class="whitespace-nowrap text-xs text-muted-foreground">{{ formatarTelefone(linha.whatsapp) }}</p>
                  </div>
                </div>
              </td>
              <td class="whitespace-nowrap px-4 py-3">
                <span class="inline-flex items-center gap-1.5 text-muted-foreground">
                  <i class="fa-solid w-3.5 text-center text-[11px] text-violet-600 dark:text-violet-300" :class="ICONE_TIPO[linha.tipo]" aria-hidden="true" />
                  <span class="text-foreground">{{ TIPOS[linha.tipo] }}</span>
                </span>
              </td>
              <td class="max-w-xs px-4 py-3">
                <span class="line-clamp-2" :class="{ 'italic text-muted-foreground': !linha.curso_nome }">{{ cursoDaLinha(linha) }}</span>
              </td>
              <td class="px-4 py-3">
                <InscricaoStatusEtiqueta :status="linha.status" />
                <p v-if="pagamentoParado(linha)" class="mt-1 flex items-center gap-1.5 whitespace-nowrap text-xs text-red-600 dark:text-red-300">
                  <i class="fa-solid fa-triangle-exclamation text-[10px]" aria-hidden="true" /> Sem pagar {{ tempoSemPagar(linha.criada_em) }}
                </p>
              </td>
              <td class="px-4 py-2">
                <div class="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    class="botao-lixeira"
                    :title="`Apagar a inscrição de ${linha.nome.split(' ')[0]}`"
                    :aria-label="`Apagar a inscrição de ${linha.nome}`"
                    @click.stop="pedirApagarUma(linha)"
                  >
                    <i class="fa-regular fa-trash-can text-[13px]" aria-hidden="true" />
                  </button>
                  <PainelBotaoWhatsApp :numero="linha.whatsapp" :nome="linha.nome" :sugestao="mensagemDaLinha(linha)" rotulo-sugestao="Usar a mensagem com o link de pagamento" />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Cartões (celular e tablet) -->
      <div class="grid gap-3 md:grid-cols-2 xl:hidden">
        <div
          v-for="linha in linhas"
          :key="linha.id"
          class="cartao-painel relative transition-shadow hover:shadow-md"
          :class="{ '!border-violet-500/50 ring-1 ring-violet-500/30': selecionados.has(linha.id) }"
        >
          <input
            type="checkbox"
            class="caixa absolute left-4 top-[1.6rem] z-10"
            :checked="selecionados.has(linha.id)"
            :aria-label="`Marcar ${linha.nome}`"
            @change="marcar(linha.id, ($event.target as HTMLInputElement).checked)"
          >
          <NuxtLink :to="`/painel/inscricao/${linha.id}`" class="block rounded-2xl p-4 pl-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 active:bg-muted/40">
            <div class="flex items-center gap-3 pr-20">
              <PainelAvatar :nome="linha.nome" />
              <div class="min-w-0">
                <p class="truncate font-medium">{{ linha.nome }}</p>
                <p class="truncate text-xs text-muted-foreground">{{ formatarTelefone(linha.whatsapp) }} · {{ TIPOS[linha.tipo] }}</p>
              </div>
            </div>
            <p class="mt-3 flex items-start gap-2 rounded-xl bg-muted/60 px-3 py-2 text-sm">
              <i class="fa-solid mt-1 w-3.5 shrink-0 text-center text-[11px] text-violet-600 dark:text-violet-300" :class="linha.curso_nome ? 'fa-book-open' : 'fa-lightbulb'" aria-hidden="true" />
              <span class="line-clamp-2" :class="{ 'italic text-muted-foreground': !linha.curso_nome }">{{ cursoDaLinha(linha) }}</span>
            </p>
            <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span class="flex flex-wrap items-center gap-2">
                <InscricaoStatusEtiqueta :status="linha.status" />
                <span v-if="pagamentoParado(linha)" class="inline-flex items-center gap-1.5 text-xs text-red-600 dark:text-red-300">
                  <i class="fa-solid fa-triangle-exclamation text-[10px]" aria-hidden="true" /> Sem pagar {{ tempoSemPagar(linha.criada_em) }}
                </span>
              </span>
              <span class="text-xs text-muted-foreground">{{ formatarDataHora(linha.criada_em) }}</span>
            </div>
          </NuxtLink>
          <div class="absolute right-4 top-4 flex items-center gap-1.5">
            <button
              type="button"
              class="botao-lixeira"
              :aria-label="`Apagar a inscrição de ${linha.nome}`"
              @click.stop="pedirApagarUma(linha)"
            >
              <i class="fa-regular fa-trash-can text-[13px]" aria-hidden="true" />
            </button>
            <PainelBotaoWhatsApp :numero="linha.whatsapp" :nome="linha.nome" :sugestao="mensagemDaLinha(linha)" rotulo-sugestao="Usar a mensagem com o link de pagamento" />
          </div>
        </div>
      </div>

      <div v-if="linhas.length < total" class="flex justify-center">
        <AppButton variant="outline" class="rounded-xl bg-card/80 shadow-sm" :loading="carregandoMais" @click="carregar(true)">
          Carregar mais ({{ total - linhas.length }})
        </AppButton>
      </div>
    </template>

    <!-- Confirmar apagar -->
    <AppModal v-model="apagarAberto" titulo="Apagar inscrições" largura="sm" :travado="apagando">
      <div v-if="apagar" class="space-y-3 text-sm">
        <p>
          <template v-if="apagar.modo === 'uma' && apagar.linha">
            Apagar a {{ TIPOS[apagar.linha.tipo].toLowerCase() }} de <strong class="font-medium">{{ apagar.linha.nome }}</strong> ({{ cursoDaLinha(apagar.linha) }})?
          </template>
          <template v-else-if="apagar.modo === 'selecionadas'">
            Apagar <strong class="font-medium">{{ apagar.quantas === 1 ? '1 inscrição marcada' : `${apagar.quantas} inscrições marcadas` }}</strong>?
          </template>
          <template v-else>
            Apagar <strong class="font-medium">{{ apagar.quantas === 1 ? 'a inscrição' : `as ${apagar.quantas} inscrições` }}</strong> que aparecem com estes filtros (não só as que estão na tela)?
          </template>
        </p>
        <p v-if="apagar.pagas" class="rounded-lg bg-amber-500/10 px-3 py-2 text-amber-800 dark:text-amber-200">
          <i class="fa-solid fa-triangle-exclamation mr-1 text-xs" aria-hidden="true" />
          {{ apagar.pagas === 1 ? '1 delas está paga' : `${apagar.pagas} delas estão pagas` }}. Apagar libera as vagas da turma e não devolve o dinheiro.
        </p>
        <p class="text-muted-foreground">Não dá para desfazer.</p>
        <p v-if="erroApagar" role="alert" class="text-red-600 dark:text-red-300">{{ erroApagar }}</p>
      </div>
      <template #rodape>
        <AppButton variant="ghost" :disabled="apagando" @click="apagar = null">Cancelar</AppButton>
        <AppButton variant="destructive" :loading="apagando" :disabled="!apagar?.quantas" @click="confirmarApagar">
          <i v-if="!apagando" class="fa-regular fa-trash-can" aria-hidden="true" />
          Apagar {{ apagar?.quantas === 1 ? '1 inscrição' : `${apagar?.quantas ?? 0} inscrições` }}
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.caixa {
  @apply h-4 w-4 cursor-pointer accent-violet-600;
}
/* Lixeira ao lado do WhatsApp: discreta, vermelha ao passar o mouse. */
.botao-lixeira {
  @apply inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/50;
}
:global(.dark) .botao-lixeira:hover {
  @apply text-red-400;
}
</style>
