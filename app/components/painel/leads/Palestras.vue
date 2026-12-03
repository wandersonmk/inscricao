<script setup lang="ts">
// Aba "Palestras" de Leads (<PainelLeadsPalestras />): todas as inscrições
// nas palestras, de quem concluiu (tem ingresso) e de quem deixou nome e
// WhatsApp e parou no meio. Números no topo (seguem a palestra escolhida),
// busca por nome, WhatsApp ou código do ingresso, filtro por palestra e por
// situação, respostas, WhatsApp com a mensagem pronta e exportar (PDF,
// imprimir, Excel e CSV, com os filtros da tela).
import type { Relatorio, TipoExportacao } from '~/utils/relatorios'

const supabase = useSupabase()
const POR_PAGINA = 50
const TABELA = 'academy_palestra_inscricoes'
const COLUNAS = 'id, palestra_id, nome, whatsapp, respostas, status, ingresso, presente_em, origem, dispositivo, valor, pagamento_meio, pago_em, criado_em, atualizado_em, concluido_em, palestra:academy_palestras(id, titulo, codigo, data_hora, campos, link_grupo)'

type PalestraDaLinha = Pick<Palestra, 'id' | 'titulo' | 'codigo' | 'data_hora' | 'campos' | 'link_grupo'>
type Linha = InscricaoPalestra & { palestra: PalestraDaLinha | null }

// ---- Filtros -------------------------------------------------------------------------
const OPCOES_ESTADO = [
  { valor: 'concluida', rotulo: 'Concluíram' },
  { valor: 'aguardando', rotulo: 'Aguardando pagamento' },
  { valor: 'desistiu', rotulo: 'Desistiram' },
  { valor: 'preenchendo', rotulo: 'Preenchendo agora' }
]

const busca = ref('')
const palestraId = ref('')
/** Situação já escolhida ao abrir (?situacao=concluida, vindo dos números de Palestras). */
const props = defineProps<{ estadoInicial?: string }>()
const estadoFiltro = ref(OPCOES_ESTADO.some(o => o.valor === props.estadoInicial) ? props.estadoInicial! : '')

const palestras = ref<Pick<Palestra, 'id' | 'titulo' | 'data_hora'>[]>([])
const opcoesPalestra = computed(() => palestras.value.map(p => ({ valor: p.id, rotulo: `${p.titulo} · ${diaCurtoDaPalestra(p.data_hora)}` })))
const temFiltro = computed(() => !!(busca.value.trim() || palestraId.value || estadoFiltro.value))

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/** Parou antes disso sem terminar = desistiu. */
function limiteDesistencia(): string {
  return new Date(Date.now() - MINUTOS_DESISTENCIA * 60_000).toISOString()
}

/** Aplica a palestra escolhida (números, lista e CSV). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- serve para qualquer select do supabase-js
function daPalestra<Q>(base: Q): Q {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const q = base as any
  return (palestraId.value ? q.eq('palestra_id', palestraId.value) : q) as Q
}

/** Aplica a busca, a palestra e a situação (lista e CSV). */
function comFiltros<Q>(base: Q): Q {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q = daPalestra(base) as any
  const limite = limiteDesistencia()
  if (estadoFiltro.value === 'concluida') q = q.eq('status', 'concluida')
  else if (estadoFiltro.value === 'aguardando') q = q.eq('status', 'aguardando_pagamento')
  else if (estadoFiltro.value === 'desistiu') q = q.eq('status', 'iniciada').lt('atualizado_em', limite)
  else if (estadoFiltro.value === 'preenchendo') q = q.eq('status', 'iniciada').gte('atualizado_em', limite)

  // Código do ingresso (8 letras e números), WhatsApp (só números) ou nome sem acento.
  const termo = busca.value.trim().replace(/\s+/g, ' ')
  const ingresso = codigoDoIngressoDigitado(termo)
  const digitos = somenteDigitos(termo)
  if (ingresso && /[/?=]/.test(termo)) {
    q = q.eq('ingresso', ingresso) // colou o link do QR Code
  } else if (ingresso && /[a-z]/i.test(termo)) {
    // Pode ser o código ou um nome de 8 letras ("Fernanda"): procura os dois.
    const nome = semAcento(termo).replace(/[^\p{L}\p{N} ]/gu, '')
    q = q.or(`ingresso.eq.${ingresso},busca.ilike.*${nome}*`)
  } else if (digitos.length >= 3 && /^[\d\s()+-]+$/.test(termo)) q = q.like('whatsapp', `%${digitos}%`)
  else if (termo) q = q.ilike('busca', `%${semAcento(termo).replace(/[%_]/g, '')}%`)
  return q as Q
}

function limparFiltros() {
  busca.value = ''
  palestraId.value = ''
  estadoFiltro.value = ''
}

// ---- Lista ---------------------------------------------------------------------------
const linhas = ref<Linha[]>([])
const total = ref(0)
const carregando = ref(true)
const carregandoMais = ref(false)
const erro = ref('')
/** Hora de referência para "preenchendo" x "desistiu" (muda a cada carga). */
const agora = ref(Date.now())

let pedido = 0
async function carregar(mais = false) {
  const meu = ++pedido
  erro.value = ''
  if (mais) carregandoMais.value = true
  else carregando.value = true

  const inicio = mais ? linhas.value.length : 0
  const { data, error, count } = await comFiltros(supabase.from(TABELA).select(COLUNAS, { count: 'exact' }))
    .order('criado_em', { ascending: false })
    .range(inicio, inicio + POR_PAGINA - 1)
  if (meu !== pedido) return // chegou resposta de um filtro antigo

  carregando.value = false
  carregandoMais.value = false
  if (error) {
    erro.value = 'Não foi possível carregar as inscrições. Tente de novo.'
    return
  }
  agora.value = Date.now()
  const novas = (data ?? []) as unknown as Linha[]
  if (mais) {
    const ja = new Set(linhas.value.map(l => l.id))
    linhas.value = [...linhas.value, ...novas.filter(l => !ja.has(l.id))]
  } else {
    linhas.value = novas
  }
  total.value = count ?? linhas.value.length
}

let espera: ReturnType<typeof setTimeout> | undefined
watch(busca, () => {
  clearTimeout(espera)
  espera = setTimeout(() => carregar(), 300)
})
watch(estadoFiltro, () => carregar())
watch(palestraId, () => {
  void carregar()
  void carregarNumeros()
})
onBeforeUnmount(() => clearTimeout(espera))

// ---- Números do topo (da palestra escolhida ou de todas) ------------------------------------
const numeros = ref<{ total: number, concluidas: number, desistiram: number } | null>(null)
const carregandoNumeros = ref(true)
const erroNumeros = ref(false)

async function carregarNumeros() {
  carregandoNumeros.value = true
  erroNumeros.value = false
  const contar = () => daPalestra(supabase.from(TABELA).select('id', { count: 'exact', head: true }))
  const [t, c, d] = await Promise.all([
    contar(),
    contar().eq('status', 'concluida'),
    contar().eq('status', 'iniciada').lt('atualizado_em', limiteDesistencia())
  ])
  carregandoNumeros.value = false
  if (t.error || c.error || d.error) {
    erroNumeros.value = true
    return
  }
  numeros.value = { total: t.count ?? 0, concluidas: c.count ?? 0, desistiram: d.count ?? 0 }
}

async function carregarPalestras() {
  const { data } = await supabase.from('academy_palestras').select('id, titulo, data_hora').order('data_hora', { ascending: false })
  palestras.value = (data ?? []) as Pick<Palestra, 'id' | 'titulo' | 'data_hora'>[]
}

function atualizar() {
  void carregar()
  void carregarNumeros()
}

onMounted(() => {
  atualizar()
  void carregarPalestras()
})

const detalheNumeros = computed(() => (palestraId.value ? 'nesta palestra' : 'em todas as palestras'))
const taxa = computed(() => {
  const n = numeros.value
  if (!n?.total) return '—'
  return `${Math.round((n.concluidas / n.total) * 100)}%`
})

// ---- Textos --------------------------------------------------------------------------
function estado(l: Linha): EstadoInscricaoPalestra {
  return estadoDaInscricaoPalestra(l, agora.value)
}

/** "Hoje, 13:45", "Ontem, 09:10" ou "02/12/2026, 13:45". */
function quando(iso: string | null): string {
  if (!iso) return '—'
  const completo = formatarDataHora(iso)
  const [dia, hora] = completo.split(', ')
  if (!hora) return completo
  const diaDe = (data: Date) => formatarDataHora(data.toISOString()).split(', ')[0]
  if (dia === diaDe(new Date())) return `Hoje, ${hora}`
  if (dia === diaDe(new Date(Date.now() - 86_400_000))) return `Ontem, ${hora}`
  return completo
}

function dataDaPalestra(l: Linha): string {
  return l.palestra ? `${diaCurtoDaPalestra(l.palestra.data_hora)}, ${horaDaPalestra(l.palestra.data_hora)}` : ''
}

function mensagem(l: Linha): string | undefined {
  return l.palestra ? mensagemInscricaoPalestra(l, l.palestra) : undefined
}

function respostasDe(l: Linha): { rotulo: string, texto: string }[] {
  const campos = l.palestra?.campos ?? []
  const lista = campos.map(c => ({ rotulo: c.rotulo, texto: respostaEmTexto(c, l.respostas[c.id]) }))
  const conhecidos = new Set(campos.map(c => c.id))
  for (const [chave, valor] of Object.entries(l.respostas ?? {})) {
    if (!conhecidos.has(chave)) lista.push({ rotulo: chave, texto: Array.isArray(valor) ? valor.join(', ') : String(valor) })
  }
  return lista
}

// ---- Respostas -----------------------------------------------------------------------
const vendo = ref<Linha | null>(null)
const vendoAberto = computed({
  get: () => vendo.value !== null,
  set: (aberto) => { if (!aberto) vendo.value = null }
})

// ---- Exportar (PDF, imprimir, Excel e CSV) ----------------------------------------------
/** Todas as inscrições com os filtros da tela (em lotes de 1.000). */
async function buscarTodas(): Promise<Linha[]> {
  const todas: Linha[] = []
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error } = await comFiltros(supabase.from(TABELA).select(COLUNAS))
      .order('criado_em', { ascending: false })
      .range(inicio, inicio + 999)
    if (error) throw error
    todas.push(...((data ?? []) as unknown as Linha[]))
    if (!data || data.length < 1000) break
  }
  return todas
}

async function relatorioLeadsPalestras(tipo: TipoExportacao): Promise<Relatorio> {
  const todas = await buscarTodas()
  const referencia = Date.now()
  const escolhida = palestras.value.find(p => p.id === palestraId.value)
  const termo = busca.value.trim()
  const situacao = OPCOES_ESTADO.find(o => o.valor === estadoFiltro.value)?.rotulo
  const n = numeros.value
  const base = {
    arquivo: `leads-palestras-${escolhida ? `${nomeDeArquivo(escolhida.titulo, 30)}-` : ''}${hojeSaoPaulo()}`,
    titulo: 'Leads das palestras',
    subtitulo: escolhida ? `${escolhida.titulo} · ${diaCurtoDaPalestra(escolhida.data_hora)}` : 'Todas as palestras',
    numeros: n
      ? [
          { rotulo: 'Concluíram', valor: String(n.concluidas), detalhe: 'com ingresso' },
          { rotulo: 'Começaram e desistiram', valor: String(n.desistiram), detalhe: `pararam há mais de ${MINUTOS_DESISTENCIA} min` },
          { rotulo: 'Total de inscrições', valor: String(n.total), detalhe: `${taxa.value} concluíram` }
        ]
      : [],
    nota: [situacao ? `Situação: ${situacao}` : 'Todas as situações', termo ? `Busca: "${termo}"` : ''].filter(Boolean).join(' · '),
    aba: 'Leads das palestras'
  }
  const situacaoDe = (l: Linha) => ESTADO_INSCRICAO_PALESTRA[estadoDaInscricaoPalestra(l, referencia)].rotulo
  if (tipo === 'pdf' || tipo === 'imprimir') {
    return {
      ...base,
      paisagem: true,
      colunas: ['Nome', 'WhatsApp', 'Palestra', 'Situação', 'Ingresso', 'Compareceu', 'Quando', 'Respostas'],
      pesos: [2.8, 2.1, 3.2, 1.6, 1.5, 1.4, 2, 4.6],
      linhas: todas.map(l => [
        l.nome,
        formatarTelefone(l.whatsapp),
        [l.palestra?.titulo, dataDaPalestra(l)].filter(Boolean).join('\n'),
        situacaoDe(l),
        l.ingresso ?? '-',
        l.presente_em ? 'Sim' : '-',
        formatarDataHora(l.concluido_em ?? l.atualizado_em),
        respostasDe(l).filter(r => r.texto).map(r => `${r.rotulo}: ${r.texto}`).join('\n')
      ])
    }
  }
  return {
    ...base,
    colunas: ['Nome', 'WhatsApp', 'Link do WhatsApp', 'Palestra', 'Data da palestra', 'Situação', 'Ingresso', 'Compareceu em', 'Começou em', 'Concluiu em', 'Origem', 'Respostas'],
    linhas: todas.map(l => [
      l.nome,
      formatarTelefone(l.whatsapp),
      linkWhatsApp(l.whatsapp),
      l.palestra?.titulo ?? '',
      dataDaPalestra(l),
      situacaoDe(l),
      l.ingresso ?? '',
      l.presente_em ? formatarDataHora(l.presente_em) : '',
      formatarDataHora(l.criado_em),
      l.concluido_em ? formatarDataHora(l.concluido_em) : '',
      l.origem ?? '',
      respostasDe(l).filter(r => r.texto).map(r => `${r.rotulo}: ${r.texto}`).join(' | ')
    ])
  }
}
</script>

<template>
  <div class="space-y-5">
    <!-- Números -->
    <div class="grid gap-3 sm:grid-cols-3">
      <PainelKpi
        rotulo="Concluíram"
        icone="fa-ticket"
        tom="esmeralda"
        :valor="String(numeros?.concluidas ?? 0)"
        :detalhe="`com ingresso, ${detalheNumeros}`"
        :carregando="carregandoNumeros"
        :erro="erroNumeros"
        @tentar-de-novo="carregarNumeros"
      />
      <PainelKpi
        rotulo="Começaram e desistiram"
        icone="fa-person-walking-arrow-right"
        tom="ambar"
        :valor="String(numeros?.desistiram ?? 0)"
        :detalhe="`pararam há mais de ${MINUTOS_DESISTENCIA} min`"
        :carregando="carregandoNumeros"
        :erro="erroNumeros"
        @tentar-de-novo="carregarNumeros"
      />
      <PainelKpi
        rotulo="Total de inscrições"
        icone="fa-address-book"
        tom="violeta"
        :valor="String(numeros?.total ?? 0)"
        :detalhe="`${taxa} concluíram, ${detalheNumeros}`"
        :carregando="carregandoNumeros"
        :erro="erroNumeros"
        @tentar-de-novo="carregarNumeros"
      />
    </div>

    <!-- Busca, palestra e situação -->
    <div class="cartao-painel space-y-3 p-3">
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_16rem_12rem_auto]">
        <div class="relative sm:col-span-2 lg:col-span-1">
          <i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" />
          <input
            v-model="busca"
            type="search"
            placeholder="Buscar por nome, WhatsApp ou ingresso"
            aria-label="Buscar por nome, WhatsApp ou código do ingresso"
            class="h-11 w-full rounded-lg border border-border bg-secondary pl-9 pr-3 text-sm placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          >
        </div>
        <AppSelect v-model="palestraId" :opcoes="opcoesPalestra" placeholder="Todas as palestras" permitir-vazio aria-label="Palestra" />
        <AppSelect v-model="estadoFiltro" :opcoes="OPCOES_ESTADO" placeholder="Todas as situações" permitir-vazio aria-label="Situação" />
        <div class="flex items-center gap-2 sm:col-span-2 lg:col-span-1">
          <AppButton v-if="temFiltro" variant="ghost" class="h-11" @click="limparFiltros">
            <i class="fa-solid fa-xmark text-xs" aria-hidden="true" /> Limpar
          </AppButton>
          <PainelExportar :montar="relatorioLeadsPalestras" :disabled="carregando || !total" classe-botao="h-11" />
          <AppButton variant="outline" class="h-11 bg-card/80" aria-label="Atualizar" title="Atualizar" :disabled="carregando" @click="atualizar">
            <i class="fa-solid fa-rotate-right text-xs" :class="{ 'motion-safe:animate-spin': carregando }" aria-hidden="true" />
          </AppButton>
        </div>
      </div>
    </div>

    <p v-if="erro" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
      {{ erro }}
      <button type="button" class="ml-2 underline" @click="carregar()">Tentar de novo</button>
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
        <i class="fa-solid fa-microphone-lines text-xl" aria-hidden="true" />
      </span>
      <p class="mx-auto mt-4 max-w-md text-sm text-muted-foreground">
        {{ temFiltro
          ? 'Nenhuma inscrição com esses filtros.'
          : 'Nenhuma inscrição em palestras ainda. Quando alguém deixar nome e WhatsApp no link de uma palestra, aparece aqui.' }}
      </p>
      <NuxtLink v-if="!temFiltro" to="/painel/palestras" class="mt-4 inline-flex items-center gap-1.5 text-sm text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">
        Ver as palestras <i class="fa-solid fa-arrow-right text-[11px]" aria-hidden="true" />
      </NuxtLink>
    </div>

    <template v-else-if="linhas.length">
      <p class="-mb-2 text-sm text-muted-foreground">
        <span class="tabular-nums text-foreground">{{ total }}</span> {{ total === 1 ? 'inscrição' : 'inscrições' }}{{ temFiltro ? ' com esses filtros' : '' }}
      </p>

      <!-- Tabela (computador grande) -->
      <div class="cartao-painel hidden overflow-hidden xl:block">
        <table class="w-full text-left text-sm">
          <thead class="border-b border-border bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
            <tr>
              <th class="px-4 py-3 font-normal">Nome</th>
              <th class="px-4 py-3 font-normal">WhatsApp</th>
              <th class="px-4 py-3 font-normal">Palestra</th>
              <th class="px-4 py-3 font-normal">Situação</th>
              <th class="px-4 py-3 font-normal">Inscrição</th>
              <th class="w-px px-4 py-3"><span class="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border">
            <tr v-for="l in linhas" :key="l.id" class="transition-colors hover:bg-violet-50/60 dark:hover:bg-violet-500/[0.06]">
              <td class="px-4 py-3">
                <div class="flex items-center gap-3">
                  <PainelAvatar :nome="l.nome" />
                  <span class="min-w-0">
                    <span class="block truncate font-medium">{{ l.nome }}</span>
                    <span v-if="l.ingresso" class="block font-mono text-xs tracking-wider text-muted-foreground">{{ l.ingresso }}</span>
                  </span>
                </div>
              </td>
              <td class="whitespace-nowrap px-4 py-3">
                <a
                  :href="linkWhatsApp(l.whatsapp, mensagem(l))"
                  target="_blank"
                  rel="noopener"
                  class="inline-flex items-center gap-1.5 text-foreground underline-offset-2 hover:text-green-700 hover:underline dark:hover:text-green-400"
                  :title="`Chamar ${l.nome.split(' ')[0]} no WhatsApp`"
                >
                  <i class="fa-brands fa-whatsapp text-[13px] text-green-600 dark:text-green-400" aria-hidden="true" />
                  {{ formatarTelefone(l.whatsapp) }}
                </a>
              </td>
              <td class="max-w-[18rem] px-4 py-3">
                <NuxtLink
                  v-if="l.palestra"
                  :to="`/painel/palestras/${l.palestra.id}`"
                  class="block truncate underline-offset-2 hover:text-violet-700 hover:underline dark:hover:text-violet-300"
                  :title="l.palestra.titulo"
                >{{ l.palestra.titulo }}</NuxtLink>
                <span class="block text-xs text-muted-foreground">{{ dataDaPalestra(l) }}</span>
              </td>
              <td class="whitespace-nowrap px-4 py-3">
                <span class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs" :class="ESTADO_INSCRICAO_PALESTRA[estado(l)].classe">
                  <i class="fa-solid text-[10px]" :class="ESTADO_INSCRICAO_PALESTRA[estado(l)].icone" aria-hidden="true" />
                  {{ ESTADO_INSCRICAO_PALESTRA[estado(l)].rotulo }}
                </span>
                <span v-if="l.presente_em" class="mt-1 block text-xs text-emerald-700 dark:text-emerald-300">Compareceu</span>
              </td>
              <td class="whitespace-nowrap px-4 py-3">
                <span class="block">{{ quando(l.criado_em) }}</span>
                <span v-if="l.concluido_em" class="block text-xs text-muted-foreground">Concluiu: {{ quando(l.concluido_em) }}</span>
                <span v-else class="block text-xs text-muted-foreground">Última ação: {{ quando(l.atualizado_em) }}</span>
              </td>
              <td class="px-4 py-2">
                <div class="flex items-center justify-end gap-1.5">
                  <AppButton variant="outline" size="sm" class="bg-card" @click="vendo = l">
                    <i class="fa-regular fa-rectangle-list text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" /> Respostas
                  </AppButton>
                  <PainelBotaoWhatsApp :numero="l.whatsapp" :nome="l.nome" :texto="mensagem(l)" />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Cartões (celular e tablet) -->
      <div class="grid gap-3 md:grid-cols-2 xl:hidden">
        <div v-for="l in linhas" :key="l.id" class="cartao-painel p-4">
          <div class="flex items-center gap-3">
            <PainelAvatar :nome="l.nome" />
            <div class="min-w-0 flex-1">
              <p class="truncate font-medium">{{ l.nome }}</p>
              <a
                :href="linkWhatsApp(l.whatsapp, mensagem(l))"
                target="_blank"
                rel="noopener"
                class="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-green-700 dark:hover:text-green-400"
              >
                <i class="fa-brands fa-whatsapp text-[12px] text-green-600 dark:text-green-400" aria-hidden="true" />
                {{ formatarTelefone(l.whatsapp) }}
              </a>
            </div>
            <span class="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs" :class="ESTADO_INSCRICAO_PALESTRA[estado(l)].classe">
              <i class="fa-solid text-[10px]" :class="ESTADO_INSCRICAO_PALESTRA[estado(l)].icone" aria-hidden="true" />
              {{ ESTADO_INSCRICAO_PALESTRA[estado(l)].rotulo }}
            </span>
          </div>
          <dl class="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl bg-muted/60 px-3 py-2.5 text-xs">
            <div class="col-span-2 min-w-0">
              <dt class="text-muted-foreground">Palestra</dt>
              <dd class="mt-0.5 truncate text-foreground">
                <NuxtLink v-if="l.palestra" :to="`/painel/palestras/${l.palestra.id}`" class="underline-offset-2 hover:underline">{{ l.palestra.titulo }}</NuxtLink>
                <span v-if="l.palestra" class="text-muted-foreground"> · {{ dataDaPalestra(l) }}</span>
              </dd>
            </div>
            <div class="min-w-0">
              <dt class="text-muted-foreground">Inscrição</dt>
              <dd class="mt-0.5 text-foreground">{{ quando(l.criado_em) }}</dd>
            </div>
            <div class="min-w-0">
              <dt class="text-muted-foreground">{{ l.ingresso ? 'Ingresso' : 'Última ação' }}</dt>
              <dd class="mt-0.5 text-foreground" :class="{ 'font-mono tracking-wider': l.ingresso }">
                {{ l.ingresso ?? quando(l.atualizado_em) }}<template v-if="l.presente_em"> · compareceu</template>
              </dd>
            </div>
          </dl>
          <div class="mt-3 flex items-center gap-1.5">
            <AppButton variant="outline" size="sm" class="flex-1" @click="vendo = l">
              <i class="fa-regular fa-rectangle-list text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" /> Respostas
            </AppButton>
            <PainelBotaoWhatsApp :numero="l.whatsapp" :nome="l.nome" :texto="mensagem(l)" />
          </div>
        </div>
      </div>

      <div v-if="linhas.length < total" class="flex justify-center">
        <AppButton variant="outline" class="rounded-xl bg-card/80 shadow-sm" :loading="carregandoMais" @click="carregar(true)">
          Carregar mais ({{ total - linhas.length }})
        </AppButton>
      </div>
    </template>

    <!-- Respostas da inscrição -->
    <AppModal v-model="vendoAberto" :titulo="vendo ? `Inscrição de ${vendo.nome.split(' ')[0]}` : 'Inscrição'" largura="lg">
      <div v-if="vendo" class="space-y-4 text-sm">
        <div class="flex flex-wrap items-center gap-3 rounded-xl bg-muted/60 px-3 py-2.5">
          <PainelAvatar :nome="vendo.nome" tamanho="sm" />
          <div class="min-w-0 flex-1">
            <p class="truncate">{{ vendo.nome }}</p>
            <p class="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
              <span>{{ formatarTelefone(vendo.whatsapp) }}</span>
              <span v-if="vendo.palestra">{{ vendo.palestra.titulo }} · {{ dataDaPalestra(vendo) }}</span>
              <span v-if="vendo.ingresso">Ingresso <span class="font-mono tracking-wider">{{ vendo.ingresso }}</span></span>
            </p>
          </div>
          <span class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs" :class="ESTADO_INSCRICAO_PALESTRA[estado(vendo)].classe">
            {{ ESTADO_INSCRICAO_PALESTRA[estado(vendo)].rotulo }}
          </span>
        </div>
        <dl v-if="respostasDe(vendo).length" class="divide-y divide-border rounded-xl border border-border">
          <div v-for="(r, n) in respostasDe(vendo)" :key="n" class="grid gap-1 px-3 py-2.5 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:gap-3">
            <dt class="text-muted-foreground">{{ r.rotulo }}</dt>
            <dd class="whitespace-pre-line break-words" :class="{ 'text-muted-foreground/70': !r.texto }">{{ r.texto || 'Sem resposta' }}</dd>
          </div>
        </dl>
        <p v-else class="text-muted-foreground">Esta palestra pede só nome e WhatsApp.</p>
        <p class="text-xs text-muted-foreground">
          Começou em {{ formatarDataHora(vendo.criado_em) }}<template v-if="vendo.concluido_em">, concluiu em {{ formatarDataHora(vendo.concluido_em) }}</template><template v-if="vendo.origem">. Origem: {{ vendo.origem }}</template>.
        </p>
      </div>
      <template #rodape>
        <AppButton variant="ghost" @click="vendoAberto = false">Fechar</AppButton>
        <AppButton v-if="vendo?.palestra" variant="outline" :to="`/painel/palestras/${vendo.palestra.id}`">
          <i class="fa-solid fa-microphone-lines text-xs" aria-hidden="true" /> Ver a palestra
        </AppButton>
        <PainelBotaoWhatsApp
          v-if="vendo"
          :numero="vendo.whatsapp"
          :nome="vendo.nome"
          :texto="mensagem(vendo)"
          :rotulo="vendo.status === 'concluida' ? 'Mandar o ingresso' : 'Chamar no WhatsApp'"
        />
      </template>
    </AppModal>
  </div>
</template>
