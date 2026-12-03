<script setup lang="ts">
// Importar planilha na Prospecção (<PainelProspeccaoImportar v-model :cursos />):
// escolher o arquivo (.xlsx ou .csv), conferir a prévia (colunas achadas pelo
// cabeçalho, que dá para trocar), importar em lotes e ver o resultado: quantos
// novos entraram, quantos já existiam, inválidos e repetidos na planilha.
// O banco garante que o mesmo WhatsApp nunca entra duas vezes.
import type { ContatoPlanilha, ImportacaoProspeccao, ResultadoImportacao } from '#shared/types/prospeccao'
import type { CampoPlanilha, Planilha } from '~/utils/lerPlanilha'

interface CursoOpcao { id: string, nome: string }

const aberto = defineModel<boolean>({ default: false })
const props = defineProps<{ cursos: CursoOpcao[] }>()
const emit = defineEmits<{
  /** Terminou (mesmo que pela metade): a página atualiza a lista e os números. */
  importou: [resultado: { importacao: string, arquivo: string, novos: number }]
  /** "Ver os novos contatos": a página filtra pela importação. */
  ver: [importacao: string, arquivo: string]
}>()

const supabase = useSupabase()

type Etapa = 'escolher' | 'previa' | 'importando' | 'pronto'
const etapa = ref<Etapa>('escolher')
const nomeArquivo = ref('')
const planilha = ref<Planilha | null>(null)
const lendo = ref(false)
const erro = ref('')
const temCabecalho = ref(true)
const colunas = ref<Record<CampoPlanilha, number>>({ whatsapp: -1, nome: -1, email: -1, cidade: -1, observacao: -1, curso: -1 })
const cursoDaLista = ref('')
const arrastando = ref(false)
const campoArquivo = ref<HTMLInputElement | null>(null)

// ---- Importações anteriores --------------------------------------------------------------
const anteriores = ref<ImportacaoProspeccao[]>([])
async function carregarAnteriores() {
  const { data } = await supabase.from('academy_prospeccao_importacoes')
    .select('id, arquivo, linhas, novos, ja_existiam, invalidos, repetidos, curso_id, autor, criado_em')
    .order('criado_em', { ascending: false })
    .limit(5)
  anteriores.value = (data ?? []) as ImportacaoProspeccao[]
}

watch(aberto, (a) => {
  if (!a || etapa.value === 'importando') return
  recomecar()
  void carregarAnteriores()
})

function recomecar() {
  etapa.value = 'escolher'
  nomeArquivo.value = ''
  planilha.value = null
  erro.value = ''
  cursoDaLista.value = ''
  resultado.value = null
  if (campoArquivo.value) campoArquivo.value.value = ''
}

// ---- Ler o arquivo -----------------------------------------------------------------------
async function aoEscolher(arquivo: File | null | undefined) {
  if (!arquivo) return
  lendo.value = true
  erro.value = ''
  try {
    const p = await lerPlanilha(arquivo)
    if (!p.linhas.length) throw new ErroPlanilha('A planilha está vazia.')
    planilha.value = p
    nomeArquivo.value = arquivo.name
    const primeira = p.linhas[0] ?? []
    temCabecalho.value = pareceCabecalho(primeira)
    achaColunas()
    etapa.value = 'previa'
  } catch (e) {
    erro.value = e instanceof ErroPlanilha ? e.message : 'Não consegui ler esse arquivo. Confira se é uma planilha .xlsx ou .csv.'
  } finally {
    lendo.value = false
    if (campoArquivo.value) campoArquivo.value.value = ''
  }
}

/**
 * Colunas pelo cabeçalho. A do telefone é conferida pelo conteúdo: se outra
 * coluna tem mais números válidos (ex.: "WhatsApp" só com o link "Abrir" e os
 * números em "Telefone"), vale a que tem os números.
 */
function achaColunas() {
  const p = planilha.value
  if (!p) return
  const achadas = temCabecalho.value
    ? colunasPeloCabecalho(p.linhas[0] ?? [])
    : { whatsapp: -1, nome: -1, email: -1, cidade: -1, observacao: -1, curso: -1 }
  const melhor = colunaComMaisTelefones(dados.value, p.colunas)
  if (melhor >= 0 && melhor !== achadas.whatsapp
    && telefonesNaColuna(dados.value, melhor) > telefonesNaColuna(dados.value, achadas.whatsapp)) {
    // A coluna dos números não fica também em outro campo.
    for (const campo of Object.keys(achadas) as CampoPlanilha[]) {
      if (achadas[campo] === melhor) achadas[campo] = -1
    }
    achadas.whatsapp = melhor
  }
  colunas.value = achadas
}
watch(temCabecalho, () => { if (etapa.value === 'previa') achaColunas() })

function aoSoltar(e: DragEvent) {
  arrastando.value = false
  void aoEscolher(e.dataTransfer?.files?.[0])
}

// ---- Prévia --------------------------------------------------------------------------------
const dados = computed(() => (planilha.value ? planilha.value.linhas.slice(temCabecalho.value ? 1 : 0) : []))
const muitasLinhas = computed(() => dados.value.length > MAX_LINHAS_PLANILHA)

const opcoesColuna = computed(() => {
  const p = planilha.value
  if (!p) return []
  const cabecalho = temCabecalho.value ? p.linhas[0] ?? [] : []
  return Array.from({ length: p.colunas }, (_, j) => ({
    valor: String(j),
    rotulo: cabecalho[j] ? `${letraDaColuna(j)} · ${cabecalho[j]}` : `Coluna ${letraDaColuna(j)}`
  }))
})

function valorColuna(campo: CampoPlanilha): string {
  return colunas.value[campo] >= 0 ? String(colunas.value[campo]) : ''
}
function escolherColuna(campo: CampoPlanilha, valor: string) {
  colunas.value = { ...colunas.value, [campo]: valor === '' ? -1 : Number(valor) }
}

/** Curso da planilha pelo nome (sem acento; igual ou um contém o outro). */
function cursoDoTexto(texto: string): string | null {
  const chave = chaveDeBusca(texto)
  if (chave.length < 3) return null
  const comChave = props.cursos.map(c => ({ id: c.id, chave: chaveDeBusca(c.nome) }))
  return comChave.find(c => c.chave === chave)?.id
    ?? comChave.find(c => c.chave.length >= 4 && (chave.includes(c.chave) || c.chave.includes(chave)))?.id
    ?? null
}

interface LinhaPreparada {
  whatsapp: string | null
  bruto: string
  nome: string
  email: string
  cidade: string
  observacao: string
  cursoTexto: string
  cursoId: string | null
}

const preparadas = computed<LinhaPreparada[]>(() => {
  const c = colunas.value
  const pega = (l: string[], i: number) => (i >= 0 ? (l[i] ?? '').trim() : '')
  return dados.value.map((l) => {
    const bruto = pega(l, c.whatsapp)
    const cursoTexto = pega(l, c.curso)
    return {
      whatsapp: whatsappDaCelula(bruto),
      bruto,
      nome: pega(l, c.nome),
      email: pega(l, c.email),
      cidade: pega(l, c.cidade),
      observacao: pega(l, c.observacao),
      cursoTexto,
      cursoId: cursoTexto ? cursoDoTexto(cursoTexto) : null
    }
  })
})

/** Válidos sem repetir (fica a primeira vez que o número aparece), inválidos e repetidos. */
const contas = computed(() => {
  const vistos = new Set<string>()
  const validos: ContatoPlanilha[] = []
  const invalidos: ContatoPlanilha[] = []
  let repetidos = 0
  for (const l of preparadas.value) {
    if (!l.whatsapp) {
      invalidos.push({ whatsapp: l.bruto.slice(0, 60) })
      continue
    }
    if (vistos.has(l.whatsapp)) {
      repetidos++
      continue
    }
    vistos.add(l.whatsapp)
    const cursoNaoAchado = l.cursoTexto && !l.cursoId ? `Curso na planilha: ${l.cursoTexto}` : ''
    validos.push({
      whatsapp: l.whatsapp,
      nome: l.nome || undefined,
      email: l.email || undefined,
      cidade: l.cidade || undefined,
      observacao: [l.observacao, cursoNaoAchado].filter(Boolean).join(' · ') || undefined,
      curso_id: l.cursoId ?? undefined
    })
  }
  return { validos, invalidos, repetidos }
})

const amostra = computed(() => preparadas.value.slice(0, 8))
const podeImportar = computed(() => etapa.value === 'previa' && colunas.value.whatsapp >= 0 && contas.value.validos.length > 0 && !muitasLinhas.value)
const opcoesCurso = computed(() => props.cursos.map(c => ({ valor: c.id, rotulo: c.nome })))
const nomeDoCurso = (id: string | null) => props.cursos.find(c => c.id === id)?.nome ?? ''

// ---- Importar --------------------------------------------------------------------------------
const enviados = ref(0)
const paraEnviar = ref(0)
const resultado = ref<{ novos: number, ja_existiam: number, invalidos: number, repetidos: number, parcial: boolean, importacao: string | null } | null>(null)

async function importar() {
  if (!podeImportar.value) return
  const envio = [...contas.value.validos, ...contas.value.invalidos]
  const repetidosNaPlanilha = contas.value.repetidos
  etapa.value = 'importando'
  erro.value = ''
  enviados.value = 0
  paraEnviar.value = envio.length
  const soma = { novos: 0, ja_existiam: 0, invalidos: 0, repetidos: repetidosNaPlanilha }
  let importacao: string | null = null
  let parcial = false
  for (let i = 0; i < envio.length; i += LOTE_IMPORTACAO) {
    const { data, error } = await supabase.rpc('academy_prospeccao_importar', {
      dados: {
        importacao,
        arquivo: nomeArquivo.value,
        linhas: dados.value.length,
        repetidos: repetidosNaPlanilha,
        curso_id: cursoDaLista.value || null,
        contatos: envio.slice(i, i + LOTE_IMPORTACAO)
      }
    })
    if (error || !data) {
      parcial = i > 0
      erro.value = i > 0
        ? `A importação parou no meio (${enviados.value} de ${envio.length} linhas enviadas). Importe a mesma planilha de novo: quem já entrou não repete.`
        : 'Não foi possível importar agora. Confira a internet e tente de novo.'
      break
    }
    const r = data as ResultadoImportacao
    importacao = r.importacao
    soma.novos += r.novos
    soma.ja_existiam += r.ja_existiam
    soma.invalidos += r.invalidos
    soma.repetidos += r.repetidos
    enviados.value = Math.min(envio.length, i + LOTE_IMPORTACAO)
  }
  if (!importacao) {
    etapa.value = 'previa'
    return
  }
  resultado.value = { ...soma, parcial, importacao }
  etapa.value = 'pronto'
  emit('importou', { importacao, arquivo: nomeArquivo.value, novos: soma.novos })
}

const porcentagem = computed(() => (paraEnviar.value ? Math.round((enviados.value / paraEnviar.value) * 100) : 0))

function verNovos() {
  if (resultado.value?.importacao && resultado.value.novos) emit('ver', resultado.value.importacao, nomeArquivo.value)
  aberto.value = false
}

function importarOutra() {
  recomecar()
  void carregarAnteriores()
}

const numero = (n: number) => n.toLocaleString('pt-BR')
</script>

<template>
  <AppModal v-model="aberto" titulo="Importar planilha" largura="xl" :travado="etapa === 'importando'">
    <!-- 1. Escolher o arquivo -->
    <div v-if="etapa === 'escolher'" class="space-y-5">
      <label
        for="arquivo-prospeccao"
        class="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors focus-within:ring-2 focus-within:ring-violet-500"
        :class="arrastando ? 'border-violet-500 bg-violet-500/10' : 'border-border bg-muted/30 hover:border-violet-400 hover:bg-violet-500/5'"
        @dragover.prevent="arrastando = true"
        @dragleave.prevent="arrastando = false"
        @drop.prevent="aoSoltar"
      >
        <span class="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-violet-600 dark:text-violet-300">
          <i class="fa-solid text-lg" :class="lendo ? 'fa-spinner motion-safe:animate-spin' : 'fa-file-excel'" aria-hidden="true" />
        </span>
        <span class="text-sm">{{ lendo ? 'Lendo a planilha...' : 'Escolha a planilha ou arraste aqui' }}</span>
        <span class="text-xs text-muted-foreground">
          Excel (.xlsx) ou .csv, até {{ numero(MAX_LINHAS_PLANILHA) }} linhas. Precisa de uma coluna com o WhatsApp ou telefone (com DDD);
          nome, e-mail, cidade, curso e observação entram se tiver.
        </span>
        <input
          id="arquivo-prospeccao"
          ref="campoArquivo"
          type="file"
          accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          class="sr-only"
          :disabled="lendo"
          @change="aoEscolher(($event.target as HTMLInputElement).files?.[0])"
        >
      </label>
      <p v-if="erro" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">{{ erro }}</p>

      <section v-if="anteriores.length" aria-labelledby="titulo-anteriores">
        <h3 id="titulo-anteriores" class="mb-2 text-sm font-medium">Últimas importações</h3>
        <ul class="divide-y divide-border rounded-xl border border-border text-sm">
          <li v-for="i in anteriores" :key="i.id" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2.5">
            <span class="min-w-0">
              <span class="block truncate">{{ i.arquivo || 'Planilha' }}</span>
              <span class="block text-xs text-muted-foreground">{{ formatarDataHora(i.criado_em) }}{{ i.autor ? ` · ${i.autor}` : '' }}{{ i.curso_id && nomeDoCurso(i.curso_id) ? ` · ${nomeDoCurso(i.curso_id)}` : '' }}</span>
            </span>
            <span class="flex flex-wrap gap-x-3 text-xs">
              <span class="text-emerald-700 dark:text-emerald-300"><span class="tabular-nums">{{ i.novos }}</span> novos</span>
              <span class="text-muted-foreground"><span class="tabular-nums">{{ i.ja_existiam }}</span> já existiam</span>
              <span v-if="i.invalidos" class="text-amber-700 dark:text-amber-300"><span class="tabular-nums">{{ i.invalidos }}</span> inválidos</span>
            </span>
          </li>
        </ul>
      </section>
    </div>

    <!-- 2. Prévia -->
    <div v-else-if="etapa === 'previa' && planilha" class="space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/60 px-4 py-3 text-sm">
        <span class="flex min-w-0 items-center gap-2">
          <i class="fa-solid fa-file-excel text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span class="truncate">{{ nomeArquivo }}</span>
          <span class="shrink-0 text-muted-foreground">· {{ numero(dados.length) }} {{ dados.length === 1 ? 'linha' : 'linhas' }}</span>
        </span>
        <AppButton variant="ghost" size="sm" @click="recomecar">
          <i class="fa-solid fa-arrow-rotate-left text-xs" aria-hidden="true" /> Trocar arquivo
        </AppButton>
      </div>

      <p v-if="muitasLinhas" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
        A planilha tem {{ numero(dados.length) }} linhas. O limite é {{ numero(MAX_LINHAS_PLANILHA) }} por vez: divida em partes e importe uma de cada vez.
      </p>

      <!-- Colunas -->
      <section aria-labelledby="titulo-colunas" class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 id="titulo-colunas" class="text-sm font-medium">Colunas da planilha</h3>
          <label class="inline-flex min-h-[2.75rem] cursor-pointer items-center gap-2 text-sm text-muted-foreground">
            <input v-model="temCabecalho" type="checkbox" class="h-4 w-4 rounded border-border accent-violet-600">
            A primeira linha é o cabeçalho
          </label>
        </div>
        <p v-if="colunas.whatsapp < 0" role="alert" class="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
          Não achei a coluna do WhatsApp/telefone. Escolha abaixo qual coluna tem o número.
        </p>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <AppSelect
            v-for="c in CAMPOS_PLANILHA"
            :key="c.campo"
            :label="c.campo === 'whatsapp' ? `${c.rotulo} (obrigatório)` : c.rotulo"
            :model-value="valorColuna(c.campo)"
            :opcoes="opcoesColuna"
            :placeholder="c.campo === 'whatsapp' ? 'Escolha a coluna' : 'Não usar'"
            :permitir-vazio="c.campo !== 'whatsapp'"
            :erro="c.campo === 'whatsapp' && colunas.whatsapp < 0 ? 'Escolha a coluna do número.' : undefined"
            @update:model-value="escolherColuna(c.campo, $event)"
          />
        </div>
      </section>

      <!-- Números da prévia -->
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div class="rounded-xl border border-border bg-card px-3 py-2.5">
          <p class="text-xs text-muted-foreground">Linhas</p>
          <p class="text-xl font-medium tabular-nums">{{ numero(dados.length) }}</p>
        </div>
        <div class="rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-3 py-2.5">
          <p class="text-xs text-emerald-800 dark:text-emerald-300">Números válidos</p>
          <p class="text-xl font-medium tabular-nums">{{ numero(contas.validos.length) }}</p>
        </div>
        <div class="rounded-xl border border-amber-500/30 bg-amber-500/5 px-3 py-2.5">
          <p class="text-xs text-amber-800 dark:text-amber-300">Inválidos (sem DDD ou incompletos)</p>
          <p class="text-xl font-medium tabular-nums">{{ numero(contas.invalidos.length) }}</p>
        </div>
        <div class="rounded-xl border border-border bg-card px-3 py-2.5">
          <p class="text-xs text-muted-foreground">Repetidos na planilha</p>
          <p class="text-xl font-medium tabular-nums">{{ numero(contas.repetidos) }}</p>
        </div>
      </div>
      <p class="-mt-2 text-xs text-muted-foreground">
        Quem já está na Prospecção não entra de novo: o resultado mostra quantos já existiam.
      </p>

      <!-- Primeiras linhas -->
      <section aria-labelledby="titulo-amostra">
        <h3 id="titulo-amostra" class="mb-2 text-sm font-medium">Primeiras linhas</h3>
        <div class="overflow-x-auto rounded-xl border border-border">
          <table class="w-full min-w-[36rem] text-left text-sm">
            <thead class="border-b border-border bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th class="px-3 py-2 font-normal">Nome</th>
                <th class="px-3 py-2 font-normal">WhatsApp</th>
                <th class="px-3 py-2 font-normal">E-mail</th>
                <th class="px-3 py-2 font-normal">Cidade</th>
                <th class="px-3 py-2 font-normal">Curso</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr v-for="(l, i) in amostra" :key="i">
                <td class="max-w-[12rem] truncate px-3 py-2">{{ l.nome || '—' }}</td>
                <td class="whitespace-nowrap px-3 py-2">
                  <span v-if="l.whatsapp">{{ formatarTelefone(l.whatsapp) }}</span>
                  <span v-else class="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-800 dark:text-amber-300" :title="l.bruto || 'Vazio'">
                    <i class="fa-solid fa-triangle-exclamation text-[9px]" aria-hidden="true" /> Inválido{{ l.bruto ? `: ${l.bruto.slice(0, 18)}` : '' }}
                  </span>
                </td>
                <td class="max-w-[12rem] truncate px-3 py-2">{{ l.email || '—' }}</td>
                <td class="max-w-[10rem] truncate px-3 py-2">{{ l.cidade || '—' }}</td>
                <td class="max-w-[12rem] truncate px-3 py-2">
                  <template v-if="l.cursoId">{{ nomeDoCurso(l.cursoId) }}</template>
                  <span v-else-if="l.cursoTexto" class="text-muted-foreground" title="Não achei esse curso; vai na observação">{{ l.cursoTexto }} (vai na observação)</span>
                  <template v-else>—</template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div class="max-w-md">
        <AppSelect
          v-model="cursoDaLista"
          label="Curso de interesse da lista (opcional)"
          :opcoes="opcoesCurso"
          placeholder="Nenhum (ou o da planilha)"
          permitir-vazio
        />
        <p class="mt-1.5 text-xs text-muted-foreground">Vale para quem não tiver um curso na planilha.</p>
      </div>

      <p v-if="erro" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">{{ erro }}</p>
    </div>

    <!-- 3. Importando -->
    <div v-else-if="etapa === 'importando'" class="space-y-3 py-6" aria-live="polite">
      <p class="text-sm">Importando {{ numero(paraEnviar) }} linhas...</p>
      <div
        class="h-2.5 overflow-hidden rounded-full bg-violet-500/15"
        role="progressbar"
        aria-label="Progresso da importação"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="porcentagem"
      >
        <div class="h-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 transition-[width] duration-300" :style="{ width: `${Math.max(4, porcentagem)}%` }" />
      </div>
      <p class="text-xs text-muted-foreground">{{ numero(enviados) }} de {{ numero(paraEnviar) }} · não feche esta janela.</p>
    </div>

    <!-- 4. Resultado -->
    <div v-else-if="etapa === 'pronto' && resultado" class="space-y-4" role="status">
      <div class="flex items-start gap-3">
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" :class="resultado.parcial ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'">
          <i class="fa-solid" :class="resultado.parcial ? 'fa-triangle-exclamation' : 'fa-check'" aria-hidden="true" />
        </span>
        <div>
          <p class="text-[15px] font-medium">{{ resultado.parcial ? 'Importação incompleta' : 'Importação concluída' }}</p>
          <p class="text-sm text-muted-foreground">{{ nomeArquivo }}</p>
        </div>
      </div>
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div class="rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-3 py-3">
          <p class="text-xs text-emerald-800 dark:text-emerald-300">Novos que entraram</p>
          <p class="text-2xl font-medium tabular-nums">{{ numero(resultado.novos) }}</p>
        </div>
        <div class="rounded-xl border border-sky-500/30 bg-sky-500/5 px-3 py-3">
          <p class="text-xs text-sky-800 dark:text-sky-300">Já existiam no sistema</p>
          <p class="text-2xl font-medium tabular-nums">{{ numero(resultado.ja_existiam) }}</p>
        </div>
        <div class="rounded-xl border border-amber-500/30 bg-amber-500/5 px-3 py-3">
          <p class="text-xs text-amber-800 dark:text-amber-300">Ignorados (número inválido)</p>
          <p class="text-2xl font-medium tabular-nums">{{ numero(resultado.invalidos) }}</p>
        </div>
        <div class="rounded-xl border border-border bg-card px-3 py-3">
          <p class="text-xs text-muted-foreground">Repetidos na planilha</p>
          <p class="text-2xl font-medium tabular-nums">{{ numero(resultado.repetidos) }}</p>
        </div>
      </div>
      <p v-if="erro" role="alert" class="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">{{ erro }}</p>
    </div>

    <template #rodape>
      <template v-if="etapa === 'escolher'">
        <AppButton variant="ghost" @click="aberto = false">Cancelar</AppButton>
      </template>
      <template v-else-if="etapa === 'previa'">
        <AppButton variant="ghost" @click="aberto = false">Cancelar</AppButton>
        <AppButton :disabled="!podeImportar" @click="importar">
          <i class="fa-solid fa-file-import text-xs" aria-hidden="true" />
          Importar {{ numero(contas.validos.length) }} {{ contas.validos.length === 1 ? 'contato' : 'contatos' }}
        </AppButton>
      </template>
      <template v-else-if="etapa === 'pronto'">
        <AppButton variant="ghost" @click="importarOutra">Importar outra</AppButton>
        <AppButton @click="verNovos">{{ resultado?.novos ? 'Ver os novos contatos' : 'Fechar' }}</AppButton>
      </template>
    </template>
  </AppModal>
</template>
