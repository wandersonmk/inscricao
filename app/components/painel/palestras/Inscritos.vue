<script setup lang="ts">
// Quem se inscreveu (ou começou e desistiu) em todas as palestras, num modal
// (<PainelPalestrasInscritos v-model="aberto" :estado />): nome, WhatsApp
// com a mensagem pronta, palestra, quando e presença. A lista completa, com
// filtros, respostas e planilha, fica em Leads › Palestras.
const props = defineProps<{ estado: 'concluida' | 'desistiu' }>()
const aberto = defineModel<boolean>({ default: false })

const supabase = useSupabase()
const LIMITE = 300

type Linha = Pick<InscricaoPalestra, 'id' | 'nome' | 'whatsapp' | 'status' | 'ingresso' | 'presente_em' | 'atualizado_em' | 'concluido_em'> & {
  palestra: Pick<Palestra, 'id' | 'titulo' | 'codigo' | 'data_hora' | 'link_grupo'> | null
}

const linhas = ref<Linha[]>([])
const carregando = ref(false)
const erro = ref('')
const busca = ref('')
const temMais = ref(false)

const concluidas = computed(() => props.estado === 'concluida')
const titulo = computed(() => (concluidas.value ? 'Inscrições concluídas' : 'Começaram e desistiram'))

async function carregar() {
  carregando.value = true
  erro.value = ''
  let q = supabase
    .from('academy_palestra_inscricoes')
    .select('id, nome, whatsapp, status, ingresso, presente_em, atualizado_em, concluido_em, palestra:academy_palestras(id, titulo, codigo, data_hora, link_grupo)')
  q = concluidas.value
    ? q.eq('status', 'concluida').order('concluido_em', { ascending: false })
    : q.eq('status', 'iniciada')
        .lt('atualizado_em', new Date(Date.now() - MINUTOS_DESISTENCIA * 60_000).toISOString())
        .order('atualizado_em', { ascending: false })
  const { data, error } = await q.limit(LIMITE + 1)
  carregando.value = false
  if (error) {
    erro.value = 'Não foi possível carregar as inscrições. Tente de novo.'
    return
  }
  const todas = (data ?? []) as unknown as Linha[]
  temMais.value = todas.length > LIMITE
  linhas.value = todas.slice(0, LIMITE)
}

watch(aberto, (a) => {
  if (!a) return
  busca.value = ''
  void carregar()
})

const visiveis = computed(() => {
  const termo = chaveDeBusca(busca.value)
  if (!termo) return linhas.value
  const digitos = termo.replace(/\D/g, '')
  return linhas.value.filter(l =>
    chaveDeBusca(`${l.nome} ${l.palestra?.titulo ?? ''} ${l.ingresso ?? ''}`).includes(termo)
    || (digitos.length >= 3 && l.whatsapp.includes(digitos)))
})

/** Quantas pessoas por palestra (resumo no topo). */
const porPalestra = computed(() => {
  const mapa = new Map<string, { titulo: string, total: number }>()
  for (const l of linhas.value) {
    const id = l.palestra?.id ?? '-'
    const item = mapa.get(id) ?? { titulo: l.palestra?.titulo ?? 'Palestra apagada', total: 0 }
    item.total++
    mapa.set(id, item)
  }
  return [...mapa.values()].sort((a, b) => b.total - a.total)
})

function quando(l: Linha): string {
  return formatarDataHora(concluidas.value ? (l.concluido_em ?? l.atualizado_em) : l.atualizado_em)
}

function linkConversa(l: Linha): string {
  return l.palestra ? linkWhatsApp(l.whatsapp, mensagemInscricaoPalestra(l, l.palestra)) : linkWhatsApp(l.whatsapp)
}

const iniciais = (nome: string) => nome.trim().split(/\s+/).slice(0, 2).map(p => p.charAt(0).toUpperCase()).join('')
</script>

<template>
  <AppModal v-model="aberto" :titulo="titulo" largura="xl" altura-fixa>
    <div class="space-y-4">
      <p class="text-sm text-muted-foreground">
        {{ concluidas
          ? 'Quem terminou a inscrição e recebeu o ingresso com QR Code.'
          : `Quem deixou nome e WhatsApp no primeiro passo e parou há mais de ${MINUTOS_DESISTENCIA} minutos, sem terminar.` }}
      </p>

      <div class="flex flex-wrap items-center gap-2">
        <div class="relative min-w-[14rem] flex-1">
          <i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground" aria-hidden="true" />
          <label for="busca-inscritos" class="sr-only">Buscar por nome, WhatsApp, palestra ou código do ingresso</label>
          <input
            id="busca-inscritos"
            v-model="busca"
            type="search"
            placeholder="Buscar por nome, WhatsApp, palestra ou ingresso"
            class="h-10 w-full rounded-lg border border-border bg-secondary pl-8 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          >
        </div>
        <NuxtLink
          :to="`/painel/leads?aba=palestras&situacao=${props.estado}`"
          class="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          @click="aberto = false"
        >
          <i class="fa-solid fa-table-list text-xs" aria-hidden="true" />
          Ver em Leads (filtros e planilha)
        </NuxtLink>
      </div>

      <!-- Por palestra -->
      <div v-if="!carregando && porPalestra.length > 1" class="flex flex-wrap gap-1.5 text-xs">
        <span v-for="p in porPalestra" :key="p.titulo" class="rounded-full border border-border px-2.5 py-1 text-muted-foreground">
          {{ p.titulo }} · <span class="tabular-nums text-foreground">{{ p.total }}</span>
        </span>
      </div>

      <p v-if="erro" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
        {{ erro }}
        <button type="button" class="ml-2 underline" @click="carregar">Tentar de novo</button>
      </p>

      <div v-if="carregando" class="space-y-2" aria-hidden="true">
        <div v-for="n in 5" :key="n" class="h-14 rounded-xl bg-muted motion-safe:animate-pulse" />
      </div>

      <p v-else-if="!erro && !linhas.length" class="rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
        {{ concluidas ? 'Ninguém concluiu a inscrição ainda.' : 'Ninguém desistiu no meio da inscrição. Ótimo sinal!' }}
      </p>

      <p v-else-if="!erro && !visiveis.length" class="rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
        Nenhuma inscrição com “{{ busca }}”.
      </p>

      <ul v-else-if="!erro" class="divide-y divide-border overflow-hidden rounded-xl border border-border" :aria-label="titulo">
        <li v-for="l in visiveis" :key="l.id" class="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 sm:flex-nowrap">
          <span
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs"
            :class="concluidas ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'"
            aria-hidden="true"
          >{{ iniciais(l.nome) }}</span>
          <div class="min-w-0 flex-1 basis-40">
            <p class="truncate text-sm">{{ l.nome }}</p>
            <p class="truncate text-xs text-muted-foreground">
              {{ formatarTelefone(l.whatsapp) }}
              <template v-if="l.ingresso"> · ingresso <span class="font-mono tracking-wide">{{ l.ingresso }}</span></template>
            </p>
          </div>
          <div class="min-w-0 flex-1 basis-48">
            <NuxtLink
              v-if="l.palestra"
              :to="`/painel/palestras/${l.palestra.id}`"
              class="block truncate text-sm hover:text-violet-700 hover:underline dark:hover:text-violet-300"
              @click="aberto = false"
            >
              {{ l.palestra.titulo }}
            </NuxtLink>
            <p v-else class="text-sm text-muted-foreground">Palestra apagada</p>
            <p class="truncate text-xs text-muted-foreground">
              {{ l.palestra ? `${diaCurtoDaPalestra(l.palestra.data_hora)}, ${horaDaPalestra(l.palestra.data_hora)}` : '' }}
            </p>
          </div>
          <div class="shrink-0 text-xs text-muted-foreground sm:w-36 sm:text-right">
            <span class="block">{{ concluidas ? 'Inscreveu-se' : 'Parou em' }} {{ quando(l) }}</span>
            <span v-if="l.presente_em" class="mt-0.5 inline-flex items-center gap-1 text-sky-700 dark:text-sky-300">
              <i class="fa-solid fa-user-check text-[10px]" aria-hidden="true" /> Compareceu
            </span>
          </div>
          <a
            :href="linkConversa(l)"
            target="_blank"
            rel="noopener"
            class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#128c7e] transition-colors hover:bg-emerald-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
            :aria-label="`Chamar ${l.nome} no WhatsApp`"
            :title="concluidas ? 'WhatsApp (com o link do ingresso)' : 'WhatsApp (lembrete para terminar)'"
          >
            <i class="fa-brands fa-whatsapp text-lg" aria-hidden="true" />
          </a>
        </li>
      </ul>

      <p v-if="temMais && !carregando" class="text-center text-xs text-muted-foreground">
        Mostrando as {{ LIMITE }} mais recentes. A lista completa está em Leads › Palestras.
      </p>
    </div>
  </AppModal>
</template>
