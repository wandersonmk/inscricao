<script setup lang="ts">
// Uma palestra no painel: números (concluíram, desistiram, compareceram), a
// entrada (check-in pelo código do ingresso ou lendo o QR Code com a câmera;
// o QR lido em Verificar ingresso também marca: "Compareceu")
// e a lista de inscritos com filtro, busca, respostas, WhatsApp (manda o
// ingresso para quem concluiu ou chama quem desistiu), presença, apagar e
// exportar (PDF, imprimir, Excel e CSV; respeita o filtro e a busca).
import type { Relatorio, TipoExportacao } from '~/utils/relatorios'

definePageMeta({ layout: 'painel', middleware: 'equipe' })

const supabase = useSupabase()
const rota = useRoute()
const id = computed(() => String(rota.params.id ?? ''))

const COLUNAS = 'id, palestra_id, nome, whatsapp, respostas, status, ingresso, presente_em, origem, dispositivo, valor, pagamento_meio, pago_em, criado_em, atualizado_em, concluido_em'

const palestra = ref<PalestraPainel | null>(null)
const inscricoes = ref<InscricaoPalestra[]>([])
const carregando = ref(true)
const naoExiste = ref(false)
const erro = ref('')
const agora = ref(Date.now())

useHead({ title: () => palestra.value?.titulo ?? 'Palestra' })

async function carregarInscricoes(): Promise<InscricaoPalestra[] | null> {
  const todas: InscricaoPalestra[] = []
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error } = await supabase.from('academy_palestra_inscricoes').select(COLUNAS)
      .eq('palestra_id', id.value).order('criado_em', { ascending: false }).range(inicio, inicio + 999)
    if (error) return null
    todas.push(...((data ?? []) as InscricaoPalestra[]))
    if (!data || data.length < 1000) break
  }
  return todas
}

async function carregar() {
  carregando.value = true
  erro.value = ''
  agora.value = Date.now()
  const [p, lista] = await Promise.all([
    supabase.from('academy_palestras_painel').select('*').eq('id', id.value).maybeSingle(),
    carregarInscricoes()
  ])
  carregando.value = false
  if (p.error || lista === null) {
    erro.value = 'Não foi possível carregar a palestra. Tente de novo.'
    return
  }
  naoExiste.value = !p.data
  palestra.value = (p.data ?? null) as PalestraPainel | null
  inscricoes.value = lista
}

let relogio: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  void carregar()
  relogio = setInterval(() => { agora.value = Date.now() }, 60_000)
})
// A câmera da entrada desliga sozinha ao sair (useLeitorQr).
onBeforeUnmount(() => clearInterval(relogio))

// ---- Números --------------------------------------------------------------------------
const estado = (i: InscricaoPalestra) => estadoDaInscricaoPalestra(i, agora.value)
const contagem = computed(() => {
  const c = { concluida: 0, aguardando: 0, desistiu: 0, preenchendo: 0, presentes: 0, pagas: 0, recebido: 0 }
  for (const i of inscricoes.value) {
    c[estado(i)]++
    if (i.presente_em) c.presentes++
    if (i.pago_em) {
      c.pagas++
      c.recebido += Number(i.valor ?? 0)
    }
  }
  return c
})
/** Palestra paga (ou que já teve pagamento): mostra o que entrou. */
const comPagamento = computed(() => (palestra.value?.valor ?? null) !== null || contagem.value.pagas > 0)
const MEIOS_PAGAMENTO: Record<string, string> = { pix: 'Pix', cartao: 'Cartão', dinheiro: 'Dinheiro', outro: 'Outro' }
/** "R$ 10,00 no Pix, 02/12/2026, 21:30" (vazio se não pagou). */
function textoPago(i: InscricaoPalestra): string {
  if (!i.pago_em) return ''
  return `${formatarMoeda(Number(i.valor ?? 0))}${i.pagamento_meio ? ` no ${MEIOS_PAGAMENTO[i.pagamento_meio] ?? i.pagamento_meio}` : ''}, ${formatarDataHora(i.pago_em)}`
}
/** Dos que concluíram, quantos % compareceram (QR Code lido na entrada). */
const taxaComparecimento = computed(() => (contagem.value.concluida ? Math.round((contagem.value.presentes / contagem.value.concluida) * 100) : null))
const taxaConclusao = computed(() => {
  const base = contagem.value.concluida + contagem.value.desistiu
  return base ? Math.round((contagem.value.concluida / base) * 100) : null
})
const situacao = computed(() => (palestra.value
  ? SITUACAO_PALESTRA_PAINEL[situacaoDaPalestra(palestra.value, contagem.value.concluida, new Date(agora.value))]
  : null))

// ---- Filtro e busca ---------------------------------------------------------------------
type Filtro = 'todos' | EstadoInscricaoPalestra | 'presentes'
const filtro = ref<Filtro>('todos')
const busca = ref('')
const FILTROS = computed<{ valor: Filtro, rotulo: string, total: number }[]>(() => [
  { valor: 'todos', rotulo: 'Todos', total: inscricoes.value.length },
  { valor: 'concluida', rotulo: 'Concluíram', total: contagem.value.concluida },
  ...(contagem.value.aguardando ? [{ valor: 'aguardando' as Filtro, rotulo: 'Aguardando pagamento', total: contagem.value.aguardando }] : []),
  { valor: 'desistiu', rotulo: 'Desistiram', total: contagem.value.desistiu },
  ...(contagem.value.preenchendo ? [{ valor: 'preenchendo' as Filtro, rotulo: 'Preenchendo', total: contagem.value.preenchendo }] : []),
  { valor: 'presentes', rotulo: 'Compareceram', total: contagem.value.presentes }
])

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

const visiveis = computed(() => {
  const termo = semAcento(busca.value.trim())
  const digitos = termo.replace(/\D/g, '')
  return inscricoes.value.filter((i) => {
    if (filtro.value === 'presentes' ? !i.presente_em : filtro.value !== 'todos' && estado(i) !== filtro.value) return false
    if (!termo) return true
    return semAcento(i.nome).includes(termo)
      || (digitos.length >= 3 && i.whatsapp.includes(digitos))
      || (!!i.ingresso && i.ingresso.toLowerCase() === termo.replace(/[\s-]/g, ''))
  })
})

// ---- Textos -------------------------------------------------------------------------------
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
const horaCurta = (iso: string) => formatarDataHora(iso).split(', ')[1] ?? ''

function mensagem(i: InscricaoPalestra): string {
  return palestra.value ? mensagemInscricaoPalestra(i, palestra.value) : ''
}

// ---- Presença -------------------------------------------------------------------------------
const marcando = ref(new Set<string>())
const avisoLista = ref('')

async function marcarPresenca(i: InscricaoPalestra, presente: boolean): Promise<boolean> {
  if (i.status !== 'concluida') return false
  marcando.value = new Set(marcando.value).add(i.id)
  const valor = presente ? new Date().toISOString() : null
  const { error } = await supabase.from('academy_palestra_inscricoes').update({ presente_em: valor }).eq('id', i.id)
  const resto = new Set(marcando.value)
  resto.delete(i.id)
  marcando.value = resto
  if (error) {
    avisoLista.value = 'Não foi possível marcar a presença. Tente de novo.'
    return false
  }
  i.presente_em = valor
  avisoLista.value = ''
  return true
}

// ---- Entrada (check-in pelo código ou pelo QR Code) ---------------------------------------
const textoEntrada = ref('')
const conferindo = ref(false)
const resultado = ref<{ tipo: 'ok' | 'aviso' | 'erro', texto: string } | null>(null)

async function conferirIngresso(texto = textoEntrada.value) {
  const codigo = codigoDoIngressoDigitado(texto)
  if (!codigo) {
    resultado.value = { tipo: 'erro', texto: 'Código inválido. São 8 letras e números (está embaixo do QR Code).' }
    return
  }
  const i = inscricoes.value.find(x => x.ingresso === codigo)
  if (!i) {
    conferindo.value = true
    // Pode ser de outra palestra (a equipe abriu a palestra errada).
    const { data } = await supabase.from('academy_palestra_inscricoes').select('nome, palestra:academy_palestras(titulo)').eq('ingresso', codigo).maybeSingle()
    conferindo.value = false
    const outra = (data as { nome: string, palestra: { titulo: string } | null } | null)
    resultado.value = outra
      ? { tipo: 'erro', texto: `O ingresso ${codigo} é de ${outra.nome}, mas de outra palestra: “${outra.palestra?.titulo ?? '—'}”.` }
      : { tipo: 'erro', texto: `Ingresso ${codigo} não encontrado.` }
    return
  }
  if (i.presente_em) {
    resultado.value = { tipo: 'aviso', texto: `${i.nome} já entrou (compareceu às ${horaCurta(i.presente_em)}).` }
    textoEntrada.value = ''
    return
  }
  conferindo.value = true
  const ok = await marcarPresenca(i, true)
  conferindo.value = false
  resultado.value = ok
    ? { tipo: 'ok', texto: `${i.nome} compareceu: presença marcada. Ingresso ${codigo}.` }
    : { tipo: 'erro', texto: 'Não foi possível marcar a presença. Tente de novo.' }
  if (ok) textoEntrada.value = ''
}

// Câmera: lê o QR Code do ingresso (useLeitorQr: leitor do navegador ou jsQR,
// que funciona também no iPhone). Continua lendo: dá para conferir uma pessoa
// atrás da outra. O mesmo QR na frente da câmera não conta de novo por 4 segundos.
const cameraAberta = ref(false)
const leitor = useLeitorQr({
  repetirDepoisDe: 4000,
  aoLer: async (texto) => {
    const codigo = codigoDoIngressoDigitado(texto)
    if (codigo) await conferirIngresso(codigo)
  }
})
const { video, suportada: temCamera } = leitor
const erroCamera = computed(() => (leitor.erro.value ? mensagemErroCamera(leitor.erro.value) : ''))

async function abrirCamera() {
  resultado.value = null
  cameraAberta.value = true
  await nextTick()
  await leitor.abrir()
}

watch(cameraAberta, (aberta) => {
  if (!aberta) leitor.fechar()
})

// ---- Respostas de uma pessoa ------------------------------------------------------------------
const vendo = ref<InscricaoPalestra | null>(null)
const vendoAberto = computed({
  get: () => vendo.value !== null,
  set: (aberto) => { if (!aberto) vendo.value = null }
})

/** Respostas na ordem dos campos (e as de campos que já saíram, no fim). */
function respostasDe(i: InscricaoPalestra): { rotulo: string, texto: string }[] {
  const campos = palestra.value?.campos ?? []
  const lista = campos.map(c => ({ rotulo: c.rotulo, texto: respostaEmTexto(c, i.respostas[c.id]) }))
  const conhecidos = new Set(campos.map(c => c.id))
  for (const [chave, valor] of Object.entries(i.respostas)) {
    if (!conhecidos.has(chave)) lista.push({ rotulo: chave, texto: Array.isArray(valor) ? valor.join(', ') : String(valor) })
  }
  return lista
}

// ---- Apagar uma inscrição ----------------------------------------------------------------------
const apagar = ref<InscricaoPalestra | null>(null)
const apagando = ref(false)
const erroApagar = ref('')
const apagarAberto = computed({
  get: () => apagar.value !== null,
  set: (aberto) => { if (!aberto && !apagando.value) apagar.value = null }
})

async function confirmarApagar() {
  const i = apagar.value
  if (!i) return
  apagando.value = true
  erroApagar.value = ''
  const { error, count } = await supabase.from('academy_palestra_inscricoes').delete({ count: 'exact' }).eq('id', i.id)
  apagando.value = false
  if (error || !count) {
    erroApagar.value = 'Não foi possível apagar. Tente de novo.'
    return
  }
  inscricoes.value = inscricoes.value.filter(x => x.id !== i.id)
  if (vendo.value?.id === i.id) vendo.value = null
  apagar.value = null
}

// ---- Exportar (PDF, imprimir, Excel e CSV) -------------------------------------------------------
/**
 * Relatório da lista na tela (filtro e busca valem). O PDF leva os números,
 * as colunas principais e as respostas juntas; a planilha, tudo separado.
 */
function relatorioPalestra(tipo: TipoExportacao): Relatorio | null {
  const p = palestra.value
  if (!p) return null
  const c = contagem.value
  const jaAconteceu = agora.value >= fimDaPalestra(p).getTime()
  const termo = busca.value.trim()
  const rotuloFiltro = FILTROS.value.find(f => f.valor === filtro.value)?.rotulo ?? 'Todos'
  const base = {
    arquivo: `palestra-${nomeDeArquivo(p.codigo)}-${hojeSaoPaulo()}`,
    titulo: 'Relatório da palestra',
    subtitulo: p.titulo,
    detalhes: [
      `${diaDaPalestra(p.data_hora)} · ${horarioDaPalestra(p)}`,
      [p.local, p.endereco].filter(Boolean).join(' · '),
      p.palestrante ? `Com ${p.palestrante}` : ''
    ].filter(Boolean),
    numeros: [
      { rotulo: 'Concluíram', valor: String(c.concluida), detalhe: p.vagas ? `de ${p.vagas} vagas` : 'com ingresso' },
      { rotulo: 'Começaram e desistiram', valor: String(c.desistiu), detalhe: 'deixaram nome e WhatsApp' },
      { rotulo: 'Taxa de conclusão', valor: taxaConclusao.value === null ? '-' : `${taxaConclusao.value}%`, detalhe: 'de quem começou' },
      { rotulo: 'Compareceram', valor: String(c.presentes), detalhe: c.concluida ? `${taxaComparecimento.value}% dos inscritos` : 'QR Code lido na entrada' },
      ...(comPagamento.value
        ? [{ rotulo: 'Recebido', valor: formatarMoeda(c.recebido), detalhe: `${c.pagas} ${c.pagas === 1 ? 'pagamento' : 'pagamentos'}${c.aguardando ? ` · ${c.aguardando} aguardando` : ''}` }]
        : [])
    ],
    nota: [filtro.value === 'todos' ? 'Todos os inscritos' : `Filtro: ${rotuloFiltro}`, termo ? `Busca: "${termo}"` : ''].filter(Boolean).join(' · '),
    aba: 'Inscritos'
  }
  /** Compareceu: "Sim, 19:42"; depois da palestra, quem concluiu e não veio: "Não". */
  const compareceu = (i: InscricaoPalestra) => (i.presente_em ? `Sim, ${horaCurta(i.presente_em)}` : i.status === 'concluida' && jaAconteceu ? 'Não' : '-')

  if (tipo === 'pdf' || tipo === 'imprimir') {
    const comRespostas = p.campos.length > 0
    return {
      ...base,
      paisagem: comRespostas,
      colunas: ['Nome', 'WhatsApp', 'Situação', 'Ingresso', 'Compareceu', 'Concluiu em', ...(comRespostas ? ['Respostas'] : [])],
      pesos: comRespostas ? [3, 2.2, 1.6, 1.5, 1.5, 2, 5.6] : [3.4, 2.4, 1.8, 1.6, 1.6, 2.2],
      linhas: visiveis.value.map(i => [
        i.nome,
        formatarTelefone(i.whatsapp),
        ESTADO_INSCRICAO_PALESTRA[estado(i)].rotulo,
        i.ingresso ?? '-',
        compareceu(i),
        i.concluido_em ? formatarDataHora(i.concluido_em) : '-',
        ...(comRespostas ? [respostasDe(i).filter(r => r.texto).map(r => `${r.rotulo}: ${r.texto}`).join('\n')] : [])
      ])
    }
  }
  return {
    ...base,
    colunas: ['Nome', 'WhatsApp', 'Link do WhatsApp', 'Situação', 'Ingresso', 'Compareceu', 'Compareceu em', 'Começou em', 'Concluiu em', 'Origem', ...(comPagamento.value ? ['Valor pago', 'Pago com', 'Pago em'] : []), ...p.campos.map(campo => campo.rotulo)],
    linhas: visiveis.value.map(i => [
      i.nome,
      formatarTelefone(i.whatsapp),
      linkWhatsApp(i.whatsapp),
      ESTADO_INSCRICAO_PALESTRA[estado(i)].rotulo,
      i.ingresso ?? '',
      compareceu(i) === '-' ? '' : compareceu(i).startsWith('Sim') ? 'Sim' : 'Não',
      i.presente_em ? formatarDataHora(i.presente_em) : '',
      formatarDataHora(i.criado_em),
      i.concluido_em ? formatarDataHora(i.concluido_em) : '',
      i.origem ?? '',
      ...(comPagamento.value
        ? [i.pago_em ? Number(i.valor ?? 0) : '', i.pago_em && i.pagamento_meio ? MEIOS_PAGAMENTO[i.pagamento_meio] ?? i.pagamento_meio : '', i.pago_em ? formatarDataHora(i.pago_em) : '']
        : []),
      ...p.campos.map(campo => respostaEmTexto(campo, i.respostas[campo.id]))
    ])
  }
}

// ---- Editar e ligar/desligar ---------------------------------------------------------------------
const editorAberto = ref(false)
function aoSalvar() {
  void carregar()
}

const mudandoAtivo = ref(false)
/** ativo = inscrições abertas (fechada segue no site); oculto = some do site. */
async function mudarSituacao(campo: 'ativo' | 'oculto', valor: boolean) {
  const p = palestra.value
  if (!p) return
  mudandoAtivo.value = true
  const { error } = await supabase.from('academy_palestras').update({ [campo]: valor, atualizado_em: new Date().toISOString() }).eq('id', p.id)
  mudandoAtivo.value = false
  if (error) avisoLista.value = 'Não foi possível mudar agora. Tente de novo.'
  else p[campo] = valor
}

const classeResultado = computed(() => ({
  ok: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200',
  aviso: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200',
  erro: 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200'
}[resultado.value?.tipo ?? 'ok']))
const iconeResultado = computed(() => ({ ok: 'fa-circle-check', aviso: 'fa-circle-info', erro: 'fa-circle-xmark' }[resultado.value?.tipo ?? 'ok']))
</script>

<template>
  <div class="space-y-5">
    <NuxtLink to="/painel/palestras" class="inline-flex items-center gap-2 rounded text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
      <i class="fa-solid fa-arrow-left text-xs" aria-hidden="true" /> Palestras
    </NuxtLink>

    <p v-if="erro" role="alert" class="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
      {{ erro }}
      <button type="button" class="ml-2 underline" @click="carregar">Tentar de novo</button>
    </p>

    <!-- Carregando -->
    <div v-if="carregando && !palestra" class="space-y-4">
      <div class="h-28 rounded-2xl bg-muted motion-safe:animate-pulse" />
      <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div v-for="n in 4" :key="n" class="h-28 rounded-2xl bg-muted motion-safe:animate-pulse" />
      </div>
      <div class="h-64 rounded-2xl bg-muted motion-safe:animate-pulse" />
    </div>

    <div v-else-if="naoExiste" class="rounded-2xl border border-dashed border-border px-6 py-16 text-center">
      <i class="fa-solid fa-microphone-lines-slash text-2xl text-muted-foreground" aria-hidden="true" />
      <p class="mt-3 text-sm text-muted-foreground">Esta palestra não existe mais.</p>
      <AppButton class="mt-5" to="/painel/palestras">Ver as palestras</AppButton>
    </div>

    <template v-else-if="palestra">
      <!-- Cabeçalho -->
      <section class="cartao-painel overflow-hidden">
        <div class="h-1" :style="{ backgroundImage: `linear-gradient(90deg, ${palestra.aparencia.cor || '#7c3aed'}, ${palestra.aparencia.cor2 || palestra.aparencia.cor || '#d946ef'})` }" aria-hidden="true" />
        <div class="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="text-xl font-semibold leading-tight">{{ palestra.titulo }}</h1>
              <span v-if="situacao" class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px]" :class="situacao.classe">
                <span class="h-1.5 w-1.5 rounded-full" :class="situacao.ponto" aria-hidden="true" />
                {{ situacao.rotulo }}
              </span>
              <span
                class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px]"
                :class="palestra.valor === null ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300'"
              >
                <i class="fa-solid text-[9px]" :class="palestra.valor === null ? 'fa-gift' : 'fa-ticket'" aria-hidden="true" />
                {{ palestra.valor === null ? 'Palestra gratuita' : `Inscrição ${formatarMoeda(palestra.valor)}` }}
              </span>
            </div>
            <ul class="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-muted-foreground">
              <li class="flex items-center gap-2">
                <i class="fa-regular fa-calendar text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" />
                {{ diaDaPalestra(palestra.data_hora) }} · {{ horarioDaPalestra(palestra) }}
              </li>
              <li v-if="palestra.local || palestra.endereco" class="flex min-w-0 items-center gap-2">
                <i class="fa-solid fa-location-dot text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" />
                <span class="truncate">{{ [palestra.local, palestra.endereco].filter(Boolean).join(' · ') }}</span>
              </li>
              <li v-if="palestra.palestrante" class="flex items-center gap-2">
                <i class="fa-solid fa-user-tie text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" />
                {{ palestra.palestrante }}
              </li>
            </ul>
            <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <PainelFormulariosLinkCurto :codigo="palestra.codigo" :ativo="palestra.ativo && !palestra.oculto" rota="p" class="max-w-full" />
              <PainelInterruptor
                :model-value="palestra.ativo"
                :rotulo="palestra.ativo ? 'Inscrições abertas' : 'Inscrições encerradas'"
                :disabled="mudandoAtivo"
                @update:model-value="mudarSituacao('ativo', $event)"
              />
              <PainelInterruptor
                :model-value="!palestra.oculto"
                :rotulo="palestra.oculto ? 'Oculta do site' : 'Visível no site'"
                :disabled="mudandoAtivo"
                @update:model-value="mudarSituacao('oculto', !$event)"
              />
            </div>
          </div>
          <div class="flex flex-wrap gap-2">
            <AppButton variant="outline" size="sm" class="bg-card/80" aria-label="Atualizar" title="Atualizar" :disabled="carregando" @click="carregar">
              <i class="fa-solid fa-rotate-right text-xs" :class="{ 'motion-safe:animate-spin': carregando }" aria-hidden="true" />
            </AppButton>
            <a
              :href="linkDaPalestra(palestra.codigo)"
              target="_blank"
              rel="noopener"
              class="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card/80 px-3 text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <i class="fa-solid fa-arrow-up-right-from-square text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" /> Abrir página
            </a>
            <AppButton size="sm" @click="editorAberto = true">
              <i class="fa-solid fa-pen text-xs" aria-hidden="true" /> Editar
            </AppButton>
          </div>
        </div>
      </section>

      <!-- Números -->
      <div class="grid grid-cols-2 gap-3" :class="comPagamento ? 'lg:grid-cols-3 2xl:grid-cols-5' : 'xl:grid-cols-4'">
        <PainelKpi
          rotulo="Concluíram"
          icone="fa-ticket"
          tom="esmeralda"
          :valor="String(contagem.concluida)"
          :detalhe="palestra.vagas ? `de ${palestra.vagas} vagas` : 'com ingresso · sem limite de vagas'"
          :carregando="carregando"
        />
        <PainelKpi
          rotulo="Começaram e desistiram"
          icone="fa-person-walking-arrow-right"
          tom="ambar"
          :valor="String(contagem.desistiu)"
          :detalhe="contagem.preenchendo ? `${contagem.preenchendo} preenchendo agora` : 'deixaram nome e WhatsApp'"
          :carregando="carregando"
        />
        <PainelKpi
          rotulo="Taxa de conclusão"
          icone="fa-chart-simple"
          tom="violeta"
          :valor="taxaConclusao === null ? '—' : `${taxaConclusao}%`"
          detalhe="de quem começou"
          :carregando="carregando"
        />
        <PainelKpi
          rotulo="Compareceram"
          icone="fa-user-check"
          tom="azul"
          :valor="String(contagem.presentes)"
          :detalhe="contagem.concluida ? `de ${contagem.concluida} inscritos · ${taxaComparecimento}%` : 'QR Code lido na entrada'"
          :carregando="carregando"
        />
        <PainelKpi
          v-if="comPagamento"
          rotulo="Recebido"
          icone="fa-sack-dollar"
          tom="esmeralda"
          :valor="formatarMoeda(contagem.recebido)"
          :detalhe="`${contagem.pagas} ${contagem.pagas === 1 ? 'pagou' : 'pagaram'}${contagem.aguardando ? ` · ${contagem.aguardando} aguardando pagamento` : ''}`"
          :carregando="carregando"
        />
      </div>

      <!-- Entrada -->
      <section class="cartao-painel p-4 sm:p-5" aria-labelledby="titulo-entrada">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <PainelSecaoTitulo icone="fa-qrcode" titulo="Entrada" texto="Digite o código do ingresso (embaixo do QR Code) ou leia o QR com a câmera para marcar a presença." />
          <span id="titulo-entrada" class="sr-only">Entrada</span>
        </div>
        <form class="mt-3 flex flex-col gap-2 sm:flex-row" @submit.prevent="conferirIngresso()">
          <label for="codigo-entrada" class="sr-only">Código do ingresso</label>
          <input
            id="codigo-entrada"
            v-model="textoEntrada"
            type="text"
            autocomplete="off"
            autocapitalize="characters"
            spellcheck="false"
            placeholder="Ex.: HK6QNRGU"
            class="h-11 min-w-0 flex-1 rounded-lg border border-border bg-secondary px-3 font-mono text-sm uppercase tracking-wider placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 sm:max-w-xs"
          >
          <AppButton type="submit" class="h-11" :loading="conferindo" :disabled="!textoEntrada.trim()">
            <i v-if="!conferindo" class="fa-solid fa-user-check text-xs" aria-hidden="true" /> Confirmar presença
          </AppButton>
          <AppButton v-if="temCamera" variant="outline" class="h-11" @click="abrirCamera">
            <i class="fa-solid fa-camera text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" /> Ler QR Code
          </AppButton>
        </form>
        <p v-if="resultado && !cameraAberta" role="status" class="mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-sm" :class="classeResultado">
          <i class="fa-solid mt-0.5" :class="iconeResultado" aria-hidden="true" />
          {{ resultado.texto }}
        </p>
      </section>

      <!-- Inscritos -->
      <section class="cartao-painel overflow-hidden" aria-labelledby="titulo-inscritos">
        <header class="space-y-3 border-b border-border px-4 py-3 sm:px-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 id="titulo-inscritos" class="text-[15px] font-medium">Inscritos</h2>
            <PainelExportar :montar="relatorioPalestra" :disabled="!visiveis.length" />
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <div role="tablist" aria-label="Filtrar inscritos" class="flex flex-wrap gap-1">
              <button
                v-for="f in FILTROS"
                :key="f.valor"
                type="button"
                role="tab"
                :aria-selected="filtro === f.valor"
                class="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                :class="filtro === f.valor ? 'bg-violet-500/10 text-violet-800 ring-1 ring-inset ring-violet-500/20 dark:text-violet-100' : 'text-muted-foreground hover:bg-muted hover:text-foreground'"
                @click="filtro = f.valor"
              >
                {{ f.rotulo }}
                <span class="rounded-full bg-muted px-1.5 text-[11px] tabular-nums">{{ f.total }}</span>
              </button>
            </div>
            <div class="relative ml-auto w-full sm:w-72">
              <i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" />
              <input
                v-model="busca"
                type="search"
                placeholder="Nome, WhatsApp ou ingresso"
                aria-label="Buscar inscritos por nome, WhatsApp ou código do ingresso"
                class="h-9 w-full rounded-lg border border-border bg-secondary pl-8 pr-3 text-sm placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
            </div>
          </div>
          <p v-if="avisoLista" role="alert" class="text-sm text-rose-600 dark:text-rose-400">{{ avisoLista }}</p>
        </header>

        <p v-if="!visiveis.length" class="px-6 py-12 text-center text-sm text-muted-foreground">
          {{ inscricoes.length
            ? 'Ninguém com esse filtro.'
            : 'Ninguém se inscreveu ainda. Divulgue o link: quem deixar nome e WhatsApp já aparece aqui, mesmo se não terminar.' }}
        </p>

        <template v-else>
          <!-- Tabela (computador) -->
          <table class="hidden w-full text-left text-sm xl:table">
            <thead class="border-b border-border bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th scope="col" class="px-5 py-3 font-normal">Nome</th>
                <th scope="col" class="px-4 py-3 font-normal">WhatsApp</th>
                <th scope="col" class="px-4 py-3 font-normal">Situação</th>
                <th scope="col" class="px-4 py-3 font-normal">Quando</th>
                <th scope="col" class="px-4 py-3 font-normal">Compareceu</th>
                <th scope="col" class="w-px px-5 py-3"><span class="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr v-for="i in visiveis" :key="i.id" class="transition-colors hover:bg-violet-50/60 dark:hover:bg-violet-500/[0.06]">
                <td class="px-5 py-3">
                  <div class="flex items-center gap-3">
                    <PainelAvatar :nome="i.nome" tamanho="sm" />
                    <div class="min-w-0">
                      <button type="button" class="block max-w-[16rem] truncate text-left font-medium hover:text-violet-700 dark:hover:text-violet-300" @click="vendo = i">{{ i.nome }}</button>
                      <span v-if="i.ingresso" class="font-mono text-xs tracking-wider text-muted-foreground">{{ i.ingresso }}</span>
                    </div>
                  </div>
                </td>
                <td class="whitespace-nowrap px-4 py-3">
                  <a :href="linkWhatsApp(i.whatsapp)" target="_blank" rel="noopener" class="inline-flex items-center gap-1.5 hover:text-green-700 hover:underline dark:hover:text-green-400">
                    <i class="fa-brands fa-whatsapp text-[13px] text-green-600 dark:text-green-400" aria-hidden="true" />
                    {{ formatarTelefone(i.whatsapp) }}
                  </a>
                </td>
                <td class="px-4 py-3">
                  <span class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px]" :class="ESTADO_INSCRICAO_PALESTRA[estado(i)].classe">
                    <i class="fa-solid text-[9px]" :class="ESTADO_INSCRICAO_PALESTRA[estado(i)].icone" aria-hidden="true" />
                    {{ ESTADO_INSCRICAO_PALESTRA[estado(i)].rotulo }}
                  </span>
                </td>
                <td class="whitespace-nowrap px-4 py-3 text-muted-foreground">
                  <span class="block">{{ i.concluido_em ? quando(i.concluido_em) : quando(i.atualizado_em) }}</span>
                  <span class="block text-xs">{{ i.concluido_em ? 'concluiu' : 'parou' }}</span>
                </td>
                <td class="px-4 py-3">
                  <button
                    v-if="i.status === 'concluida'"
                    type="button"
                    class="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-60"
                    :class="i.presente_em ? 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300' : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground'"
                    :disabled="marcando.has(i.id)"
                    :aria-pressed="!!i.presente_em"
                    :title="i.presente_em ? 'Desmarcar (não compareceu)' : 'Marcar que compareceu'"
                    @click="marcarPresenca(i, !i.presente_em)"
                  >
                    <i class="fa-solid text-[11px]" :class="i.presente_em ? 'fa-user-check' : 'fa-user-plus'" aria-hidden="true" />
                    {{ i.presente_em ? `Compareceu · ${horaCurta(i.presente_em)}` : 'Marcar' }}
                  </button>
                  <span v-else class="text-xs text-muted-foreground">—</span>
                </td>
                <td class="px-5 py-2">
                  <div class="flex items-center justify-end gap-1.5">
                    <AppButton variant="outline" size="sm" class="bg-card" @click="vendo = i">
                      <i class="fa-regular fa-rectangle-list text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" /> Respostas
                    </AppButton>
                    <button type="button" class="botao-lixeira" :aria-label="`Apagar a inscrição de ${i.nome}`" :title="`Apagar a inscrição de ${i.nome.split(' ')[0]}`" @click="apagar = i">
                      <i class="fa-regular fa-trash-can text-[13px]" aria-hidden="true" />
                    </button>
                    <PainelBotaoWhatsApp :numero="i.whatsapp" :nome="i.nome" :texto="mensagem(i)" />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          <!-- Cartões (celular e tablet) -->
          <ul class="divide-y divide-border xl:hidden">
            <li v-for="i in visiveis" :key="i.id" class="space-y-3 px-4 py-4">
              <div class="flex items-center gap-3">
                <PainelAvatar :nome="i.nome" tamanho="sm" />
                <div class="min-w-0 flex-1">
                  <button type="button" class="block max-w-full truncate text-left font-medium" @click="vendo = i">{{ i.nome }}</button>
                  <a :href="linkWhatsApp(i.whatsapp)" target="_blank" rel="noopener" class="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                    <i class="fa-brands fa-whatsapp text-[12px] text-green-600 dark:text-green-400" aria-hidden="true" />
                    {{ formatarTelefone(i.whatsapp) }}
                  </a>
                </div>
                <span class="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px]" :class="ESTADO_INSCRICAO_PALESTRA[estado(i)].classe">
                  {{ ESTADO_INSCRICAO_PALESTRA[estado(i)].rotulo }}
                </span>
              </div>
              <p class="text-xs text-muted-foreground">
                {{ i.concluido_em ? `Concluiu ${quando(i.concluido_em).toLowerCase()}` : `Parou ${quando(i.atualizado_em).toLowerCase()}` }}
                <span v-if="i.ingresso" class="ml-1 font-mono tracking-wider">· {{ i.ingresso }}</span>
              </p>
              <div class="flex flex-wrap items-center gap-1.5">
                <button
                  v-if="i.status === 'concluida'"
                  type="button"
                  class="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs transition-colors disabled:opacity-60"
                  :class="i.presente_em ? 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300' : 'border-border text-muted-foreground hover:bg-muted'"
                  :disabled="marcando.has(i.id)"
                  :aria-pressed="!!i.presente_em"
                  @click="marcarPresenca(i, !i.presente_em)"
                >
                  <i class="fa-solid text-[11px]" :class="i.presente_em ? 'fa-user-check' : 'fa-user-plus'" aria-hidden="true" />
                  {{ i.presente_em ? `Compareceu · ${horaCurta(i.presente_em)}` : 'Marcar presença' }}
                </button>
                <AppButton variant="outline" size="sm" class="flex-1" @click="vendo = i">
                  <i class="fa-regular fa-rectangle-list text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" /> Respostas
                </AppButton>
                <button type="button" class="botao-lixeira" :aria-label="`Apagar a inscrição de ${i.nome}`" @click="apagar = i">
                  <i class="fa-regular fa-trash-can text-[13px]" aria-hidden="true" />
                </button>
                <PainelBotaoWhatsApp :numero="i.whatsapp" :nome="i.nome" :texto="mensagem(i)" />
              </div>
            </li>
          </ul>
        </template>
      </section>

      <PainelPalestrasEditor v-model="editorAberto" :palestra="palestra" @salvo="aoSalvar" />
    </template>

    <!-- Respostas de uma pessoa -->
    <AppModal v-model="vendoAberto" :titulo="vendo ? vendo.nome : 'Inscrição'" largura="lg">
      <div v-if="vendo && palestra" class="space-y-4 text-sm">
        <div class="flex flex-wrap items-center gap-3 rounded-xl bg-muted/60 px-3 py-2.5">
          <PainelAvatar :nome="vendo.nome" tamanho="sm" />
          <div class="min-w-0 flex-1">
            <p class="flex flex-wrap items-center gap-2">
              {{ formatarTelefone(vendo.whatsapp) }}
              <span class="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px]" :class="ESTADO_INSCRICAO_PALESTRA[estado(vendo)].classe">
                {{ ESTADO_INSCRICAO_PALESTRA[estado(vendo)].rotulo }}
              </span>
            </p>
            <p class="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
              <span>Começou: {{ formatarDataHora(vendo.criado_em) }}</span>
              <span v-if="vendo.concluido_em">Concluiu: {{ formatarDataHora(vendo.concluido_em) }}</span>
              <span v-if="vendo.presente_em">Compareceu: {{ formatarDataHora(vendo.presente_em) }}</span>
              <span v-if="vendo.pago_em">Pagou: {{ textoPago(vendo) }}</span>
              <span v-if="vendo.origem">Origem: {{ vendo.origem }}</span>
              <span v-if="vendo.dispositivo">{{ vendo.dispositivo }}</span>
            </p>
          </div>
        </div>
        <div v-if="vendo.ingresso" class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2.5">
          <span>Ingresso <span class="ml-1 font-mono tracking-wider">{{ vendo.ingresso }}</span></span>
          <a :href="linkDoIngressoNoPainel(palestra.codigo, vendo.ingresso)" target="_blank" rel="noopener" class="inline-flex items-center gap-1.5 text-xs text-violet-700 hover:underline dark:text-violet-300">
            <i class="fa-solid fa-qrcode" aria-hidden="true" /> Abrir o ingresso
          </a>
        </div>
        <p v-if="vendo.status === 'aguardando_pagamento'" class="rounded-lg bg-violet-500/10 px-3 py-2 text-xs text-violet-800 dark:text-violet-200">
          Respondeu tudo e ainda não pagou<template v-if="vendo.valor"> ({{ formatarMoeda(Number(vendo.valor)) }})</template>. O botão do WhatsApp já leva uma mensagem com o link para pagar.
        </p>
        <p v-else-if="vendo.status !== 'concluida'" class="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
          Parou depois do nome e do WhatsApp. O botão do WhatsApp já leva uma mensagem com o link para terminar.
        </p>
        <dl v-if="respostasDe(vendo).length" class="divide-y divide-border rounded-xl border border-border">
          <div v-for="(r, n) in respostasDe(vendo)" :key="n" class="grid gap-1 px-3 py-2.5 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:gap-3">
            <dt class="text-muted-foreground">{{ r.rotulo }}</dt>
            <dd class="whitespace-pre-line break-words" :class="{ 'text-muted-foreground/70': !r.texto }">{{ r.texto || 'Sem resposta' }}</dd>
          </div>
        </dl>
        <p v-else class="text-muted-foreground">Esta palestra pede só nome e WhatsApp.</p>
      </div>
      <template #rodape>
        <AppButton variant="ghost" @click="vendo = null">Fechar</AppButton>
        <PainelBotaoWhatsApp v-if="vendo" :numero="vendo.whatsapp" :nome="vendo.nome" :texto="mensagem(vendo)" :rotulo="vendo.status === 'concluida' ? 'Mandar o ingresso' : 'Chamar no WhatsApp'" />
      </template>
    </AppModal>

    <!-- Câmera (QR Code do ingresso) -->
    <AppModal v-model="cameraAberta" titulo="Ler o QR Code do ingresso" largura="md">
      <div class="space-y-3">
        <div class="relative overflow-hidden rounded-xl bg-black">
          <!-- Vídeo da câmera (sem áudio, sem legenda). -->
          <video ref="video" class="aspect-square w-full object-cover" muted playsinline />
          <span class="pointer-events-none absolute inset-[18%] rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgb(0_0_0/0.35)]" aria-hidden="true" />
        </div>
        <p v-if="erroCamera" role="alert" class="text-sm text-rose-600 dark:text-rose-400">{{ erroCamera }}</p>
        <p v-else-if="resultado" role="status" class="flex items-start gap-2 rounded-lg border px-3 py-2 text-sm" :class="classeResultado">
          <i class="fa-solid mt-0.5" :class="iconeResultado" aria-hidden="true" />
          {{ resultado.texto }}
        </p>
        <p v-else class="text-sm text-muted-foreground">Aponte a câmera para o QR Code. A presença é marcada sozinha e a câmera continua aberta para a próxima pessoa.</p>
      </div>
      <template #rodape>
        <AppButton variant="ghost" @click="cameraAberta = false">Fechar</AppButton>
      </template>
    </AppModal>

    <!-- Confirmar apagar -->
    <AppModal v-model="apagarAberto" titulo="Apagar inscrição" largura="sm" :travado="apagando">
      <div v-if="apagar" class="space-y-3 text-sm">
        <p>Apagar a inscrição de <strong class="font-medium">{{ apagar.nome }}</strong> ({{ formatarTelefone(apagar.whatsapp) }})?</p>
        <p v-if="apagar.ingresso" class="text-muted-foreground">O ingresso {{ apagar.ingresso }} deixa de valer.</p>
        <p class="text-muted-foreground">Não dá para desfazer.</p>
        <p v-if="erroApagar" role="alert" class="text-red-600 dark:text-red-300">{{ erroApagar }}</p>
      </div>
      <template #rodape>
        <AppButton variant="ghost" :disabled="apagando" @click="apagar = null">Cancelar</AppButton>
        <AppButton variant="destructive" :loading="apagando" @click="confirmarApagar">
          <i v-if="!apagando" class="fa-regular fa-trash-can" aria-hidden="true" /> Apagar
        </AppButton>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
/* Lixeira discreta, vermelha ao passar o mouse (igual à de Leads). */
.botao-lixeira {
  @apply inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/50;
}
:global(.dark) .botao-lixeira:hover {
  @apply text-red-400;
}
</style>
