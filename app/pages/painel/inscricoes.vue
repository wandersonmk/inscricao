<script setup lang="ts">
import { STATUS, STATUS_DO_TIPO, TIPOS } from '~/constants/app'

definePageMeta({ layout: 'painel', middleware: 'equipe' })
useHead({ title: 'Inscrições' })

type Linha = Pick<Inscricao, 'id' | 'criada_em' | 'nome' | 'whatsapp' | 'tipo' | 'curso_nome' | 'curso_sugerido' | 'status'>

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
const filtroCurso = ref('')
const filtroStatus = ref(filtroDaUrl('status', Object.keys(STATUS)))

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

const temFiltro = computed(() => !!(busca.value.trim() || filtroTipo.value || filtroCurso.value || filtroStatus.value))

// Status que não existe no tipo escolhido sai do filtro.
watch(filtroTipo, (tipo) => {
  if (tipo && filtroStatus.value && !STATUS_DO_TIPO[tipo as TipoInscricao].includes(filtroStatus.value as StatusInscricao)) {
    filtroStatus.value = ''
  }
})

let pedido = 0
async function carregar(maisLinhas = false) {
  const meu = ++pedido
  erro.value = ''
  if (maisLinhas) carregandoMais.value = true
  else carregando.value = true

  const inicio = maisLinhas ? linhas.value.length : 0
  let consulta = supabase
    .from('academy_inscricoes')
    .select('id, criada_em, nome, whatsapp, tipo, curso_nome, curso_sugerido, status', { count: 'exact' })
    .order('criada_em', { ascending: false })
    .range(inicio, inicio + POR_PAGINA - 1)

  if (filtroTipo.value) consulta = consulta.eq('tipo', filtroTipo.value)
  if (filtroStatus.value) consulta = consulta.eq('status', filtroStatus.value)
  if (filtroCurso.value === SUGESTOES) consulta = consulta.not('curso_sugerido', 'is', null)
  else if (filtroCurso.value) consulta = consulta.eq('curso_id', filtroCurso.value)

  // Só números (e espaços, parênteses, traço): procura no WhatsApp. Senão, no nome.
  const termo = busca.value.trim()
  const digitos = somenteDigitos(termo)
  if (digitos.length >= 3 && /^[\d\s()+-]+$/.test(termo)) consulta = consulta.like('whatsapp', `%${digitos}%`)
  else if (termo) consulta = consulta.ilike('nome', `%${termo.replace(/[%_]/g, '')}%`)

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
}

let espera: ReturnType<typeof setTimeout> | undefined
watch(busca, () => {
  clearTimeout(espera)
  espera = setTimeout(() => carregar(), 300)
})
watch([filtroTipo, filtroCurso, filtroStatus], () => carregar())

function limparFiltros() {
  busca.value = ''
  filtroTipo.value = ''
  filtroCurso.value = ''
  filtroStatus.value = ''
}

function cursoDaLinha(linha: Linha) {
  return linha.curso_nome || linha.curso_sugerido || '—'
}

/** "02/12/2026, 17:02" em duas partes (data em cima, hora embaixo). */
function dataEHora(iso: string) {
  const [data, hora] = formatarDataHora(iso).split(', ')
  return { data: data ?? '', hora: hora ?? '' }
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
              @click="navigateTo(`/painel/inscricao/${linha.id}`)"
            >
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
              <td class="px-4 py-3"><InscricaoStatusEtiqueta :status="linha.status" /></td>
              <td class="px-4 py-2"><PainelBotaoWhatsApp :numero="linha.whatsapp" :nome="linha.nome" /></td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Cartões (celular e tablet) -->
      <div class="grid gap-3 md:grid-cols-2 xl:hidden">
        <div v-for="linha in linhas" :key="linha.id" class="cartao-painel relative transition-shadow hover:shadow-md">
          <NuxtLink :to="`/painel/inscricao/${linha.id}`" class="block rounded-2xl p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 active:bg-muted/40">
            <div class="flex items-center gap-3 pr-11">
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
              <InscricaoStatusEtiqueta :status="linha.status" />
              <span class="text-xs text-muted-foreground">{{ formatarDataHora(linha.criada_em) }}</span>
            </div>
          </NuxtLink>
          <PainelBotaoWhatsApp :numero="linha.whatsapp" :nome="linha.nome" class="absolute right-4 top-4" />
        </div>
      </div>

      <div v-if="linhas.length < total" class="flex justify-center">
        <AppButton variant="outline" class="rounded-xl bg-card/80 shadow-sm" :loading="carregandoMais" @click="carregar(true)">
          Carregar mais ({{ total - linhas.length }})
        </AppButton>
      </div>
    </template>
  </div>
</template>
