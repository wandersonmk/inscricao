<script setup lang="ts">
// Verificar ingresso (pensada para o celular, na porta da palestra): a equipe
// lê o QR Code do ingresso com a câmera (ou digita o código) e vê na hora se
// ele é verdadeiro, de quem é e de qual palestra. Daqui mesmo confirma a
// entrada (presente_em). A câmera usa o leitor do navegador (Android) ou o
// jsQR (iPhone): useLeitorQr.
import type { ErroCamera } from '~/composables/useLeitorQr'

definePageMeta({ layout: 'painel', middleware: 'equipe' })
useHead({ title: 'Verificar ingresso' })

const supabase = useSupabase()

type PalestraDoIngresso = Pick<Palestra, 'id' | 'titulo' | 'codigo' | 'data_hora' | 'duracao_min' | 'local'>
type IngressoLido = Pick<InscricaoPalestra, 'id' | 'nome' | 'whatsapp' | 'status' | 'ingresso' | 'presente_em'> & {
  palestra: PalestraDoIngresso | null
}

const COLUNAS = 'id, nome, whatsapp, status, ingresso, presente_em, palestra:academy_palestras(id, titulo, codigo, data_hora, duracao_min, local)'

/** O que a leitura encontrou (a presença é olhada à parte). */
type TipoLeitura = 'ingresso' | 'nao-encontrado' | 'nao-e-ingresso' | 'link-da-palestra' | 'codigo-invalido' | 'nao-concluida' | 'falha'
type Origem = 'camera' | 'digitado'

interface Leitura {
  chave: number
  tipo: TipoLeitura
  /** Código do ingresso (8 letras e números), quando deu para tirar um. */
  codigo: string | null
  /** O que veio do QR Code ou foi digitado (para conferir de novo). */
  texto: string
  origem: Origem
  inscricao: IngressoLido | null
  /** A entrada foi confirmada nesta tela (verde). Se já tinha entrada antes: âmbar. */
  confirmadaAqui: boolean
  lidoEm: number
}

/** Como aparece: válido (sem entrada), entrada confirmada agora, já entrou, inválido ou falha. */
type Visual = 'valido' | 'confirmado' | 'ja-entrou' | 'invalido' | 'falha'

function visualDe(l: Leitura): Visual {
  if (l.tipo === 'falha') return 'falha'
  if (l.tipo !== 'ingresso' || !l.inscricao) return 'invalido'
  if (!l.inscricao.presente_em) return 'valido'
  return l.confirmadaAqui ? 'confirmado' : 'ja-entrou'
}

const INVALIDO: Record<Exclude<TipoLeitura, 'ingresso' | 'falha'>, { titulo: string, texto: string, curto: string }> = {
  'nao-encontrado': {
    titulo: 'Ingresso não encontrado',
    texto: 'Não existe nenhum ingresso com este código. Pode ser falso ou de uma inscrição apagada.',
    curto: 'Não encontrado'
  },
  'nao-e-ingresso': {
    titulo: 'Este QR Code não é um ingresso',
    texto: 'O QR Code lido não é de um ingresso das palestras. Peça o QR Code do ingresso, que aparece depois de concluir a inscrição.',
    curto: 'Não é ingresso'
  },
  'link-da-palestra': {
    titulo: 'Este QR Code não é um ingresso',
    texto: 'É o link de inscrição da palestra, não um ingresso. O ingresso (com outro QR Code) aparece depois de concluir a inscrição.',
    curto: 'Não é ingresso'
  },
  'codigo-invalido': {
    titulo: 'Código inválido',
    texto: 'O código do ingresso tem 8 letras e números e fica embaixo do QR Code. Confira e digite de novo.',
    curto: 'Código inválido'
  },
  'nao-concluida': {
    titulo: 'Inscrição não concluída',
    texto: 'Esta inscrição não foi concluída: o ingresso não vale.',
    curto: 'Não concluída'
  }
}

const TOM: Record<Visual, { caixa: string, selo: string, icone: string, titulo: string, texto: string, etiqueta: string }> = {
  valido: {
    caixa: 'border-emerald-500/50 bg-emerald-500/10',
    selo: 'bg-emerald-600 text-white',
    icone: 'fa-circle-check',
    titulo: 'text-emerald-800 dark:text-emerald-200',
    texto: 'text-emerald-900/80 dark:text-emerald-100/80',
    etiqueta: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300'
  },
  confirmado: {
    caixa: 'border-emerald-500/50 bg-emerald-500/10',
    selo: 'bg-emerald-600 text-white',
    icone: 'fa-circle-check',
    titulo: 'text-emerald-800 dark:text-emerald-200',
    texto: 'text-emerald-900/80 dark:text-emerald-100/80',
    etiqueta: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
  },
  'ja-entrou': {
    caixa: 'border-amber-500/60 bg-amber-500/10',
    selo: 'bg-amber-500 text-white',
    icone: 'fa-triangle-exclamation',
    titulo: 'text-amber-800 dark:text-amber-200',
    texto: 'text-amber-900/80 dark:text-amber-100/80',
    etiqueta: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
  },
  invalido: {
    caixa: 'border-rose-500/60 bg-rose-500/10',
    selo: 'bg-rose-600 text-white',
    icone: 'fa-circle-xmark',
    titulo: 'text-rose-800 dark:text-rose-200',
    texto: 'text-rose-900/80 dark:text-rose-100/80',
    etiqueta: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
  },
  falha: {
    caixa: 'border-border bg-muted/50',
    selo: 'bg-muted-foreground/20 text-foreground',
    icone: 'fa-wifi',
    titulo: 'text-foreground',
    texto: 'text-muted-foreground',
    etiqueta: 'border-border text-muted-foreground'
  }
}

// ---- Datas e textos -----------------------------------------------------------------------
/** "às 19:42" (hoje) ou "em 01/12, às 19:42". */
function quandoEntrou(iso: string): string {
  const partes = partesDaDataHora(iso)
  if (!partes) return ''
  if (partes.dia === hojeSaoPaulo()) return `às ${partes.hora}`
  return `em ${partes.dia.slice(8, 10)}/${partes.dia.slice(5, 7)}, às ${partes.hora}`
}

function ehDeHoje(l: Leitura): boolean {
  const p = l.inscricao?.palestra
  return !!p && partesDaDataHora(p.data_hora)?.dia === hojeSaoPaulo()
}

/** "Este ingresso é da palestra de 22/12, às 20h39..." quando a palestra não é hoje. */
function avisoDoDia(l: Leitura): string {
  const p = l.inscricao?.palestra
  if (l.tipo !== 'ingresso' || !p) return ''
  const partes = partesDaDataHora(p.data_hora)
  const hoje = hojeSaoPaulo()
  if (!partes || partes.dia === hoje) return ''
  const [ano, mes, dia] = partes.dia.split('-')
  const data = `${dia}/${mes}${ano === hoje.slice(0, 4) ? '' : `/${ano}`}`
  const quando = partes.dia < hoje ? 'essa data já passou' : 'essa data ainda não chegou'
  return `Este ingresso é da palestra de ${data}, às ${horaDaPalestra(p.data_hora)}. Não é hoje: ${quando}.`
}

function textosDe(l: Leitura): { titulo: string, texto: string, curto: string } {
  const entrada = l.inscricao?.presente_em
  switch (visualDe(l)) {
    case 'valido': return { titulo: 'Ingresso válido', texto: 'Confira o nome e confirme a entrada.', curto: 'Válido, sem entrada' }
    case 'confirmado': return { titulo: 'Ingresso válido', texto: `Entrada confirmada ${entrada ? quandoEntrou(entrada) : ''}.`, curto: `Entrou ${entrada ? quandoEntrou(entrada) : ''}` }
    case 'ja-entrou': return { titulo: 'Já entrou', texto: `Entrada já registrada ${entrada ? quandoEntrou(entrada) : ''}. Este ingresso já foi usado.`, curto: 'Já tinha entrado' }
    case 'falha': return { titulo: 'Não deu para verificar', texto: 'O sistema não respondeu. Confira a internet e tente de novo.', curto: 'Não verificado' }
    default: return INVALIDO[l.tipo as keyof typeof INVALIDO] ?? INVALIDO['nao-encontrado']
  }
}

/** Nome (ou o que der) para o histórico. */
function quemDe(l: Leitura): string {
  if (l.inscricao) return l.inscricao.nome
  if (l.codigo) return `Código ${l.codigo}`
  return l.origem === 'digitado' ? `“${l.texto.slice(0, 24)}”` : 'QR Code desconhecido'
}

const HORA = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
const horaDe = (ms: number) => HORA.format(new Date(ms))

// ---- Consulta -----------------------------------------------------------------------------
let proximaChave = 0

/** Link do QR Code com ?ingresso= (mesmo se o código não tiver o formato certo). */
const INGRESSO_NO_LINK = /[?&]ingresso=([^&#\s]+)/i
/** Link de inscrição da palestra (https://site/p/<codigo>), sem ingresso. */
const LINK_DA_PALESTRA = /^https?:\/\/[^\s/]+\/p\/[\w-]+\/?(?:[?#]|$)/i

async function consultar(texto: string, origem: Origem): Promise<Leitura> {
  const base: Leitura = { chave: ++proximaChave, tipo: 'nao-encontrado', codigo: null, texto, origem, inscricao: null, confirmadaAqui: false, lidoEm: Date.now() }
  const codigo = codigoDoIngressoDigitado(texto)
  if (!codigo) {
    // Link de ingresso com um código que nem tem o formato: não existe (falso).
    const noLink = INGRESSO_NO_LINK.exec(texto)?.[1]
    if (noLink) return { ...base, codigo: noLink.slice(0, 16).toUpperCase() }
    if (origem === 'digitado') return { ...base, tipo: 'codigo-invalido' }
    return { ...base, tipo: LINK_DA_PALESTRA.test(texto.trim()) ? 'link-da-palestra' : 'nao-e-ingresso' }
  }
  const { data, error } = await supabase.from('academy_palestra_inscricoes').select(COLUNAS).eq('ingresso', codigo).maybeSingle()
  if (error) return { ...base, tipo: 'falha', codigo }
  if (!data) return { ...base, codigo }
  const inscricao = data as unknown as IngressoLido
  return { ...base, codigo, inscricao, tipo: inscricao.status === 'concluida' ? 'ingresso' : 'nao-concluida' }
}

const historico = ref<Leitura[]>([])
const atual = ref<Leitura | null>(null)
const verificando = ref(false)
const salvando = ref(false)
const erroAcao = ref('')
const confirmadasNaSessao = ref(0)
const caixaResultado = ref<HTMLElement | null>(null)

async function focarResultado() {
  await nextTick()
  caixaResultado.value?.focus()
}

/** Confere o texto (QR ou digitado) e mostra o resultado. `auto`: pode confirmar sozinho. */
async function verificar(texto: string, origem: Origem, auto = origem === 'camera') {
  if (verificando.value || salvando.value) return
  pausar()
  verificando.value = true
  erroAcao.value = ''
  const nova = await consultar(texto, origem)
  verificando.value = false
  // Últimos 5, sem repetir o mesmo ingresso.
  historico.value = [nova, ...historico.value.filter(h => (nova.codigo ? h.codigo !== nova.codigo : h.texto !== nova.texto))].slice(0, 5)
  atual.value = historico.value[0] ?? null
  const l = atual.value
  if (auto && autoConfirmar.value && l && visualDe(l) === 'valido' && ehDeHoje(l)) await confirmarEntrada(l)
  await focarResultado()
}

// ---- Entrada (presente_em) ------------------------------------------------------------------
async function confirmarEntrada(l = atual.value) {
  const i = l?.inscricao
  if (!l || !i || l.tipo !== 'ingresso' || i.presente_em || salvando.value) return
  salvando.value = true
  erroAcao.value = ''
  // Só marca se ninguém marcou antes (dois celulares na porta).
  const { data, error } = await supabase.from('academy_palestra_inscricoes')
    .update({ presente_em: new Date().toISOString() })
    .eq('id', i.id)
    .is('presente_em', null)
    .select('presente_em')
    .maybeSingle()
  if (error) {
    salvando.value = false
    erroAcao.value = 'Não foi possível confirmar a entrada. Confira a internet e tente de novo.'
    return
  }
  const marcada = (data as { presente_em: string | null } | null)?.presente_em
  if (marcada) {
    i.presente_em = marcada
    l.confirmadaAqui = true
    confirmadasNaSessao.value++
    navigator.vibrate?.(40)
  } else {
    // Ninguém atualizado: outra pessoa confirmou primeiro (ou a inscrição foi apagada).
    const { data: agora } = await supabase.from('academy_palestra_inscricoes').select('presente_em').eq('id', i.id).maybeSingle()
    const jaTinha = (agora as { presente_em: string | null } | null)?.presente_em
    if (jaTinha) {
      i.presente_em = jaTinha
      l.confirmadaAqui = false
    } else {
      erroAcao.value = 'Não foi possível confirmar a entrada. Confira o ingresso de novo.'
    }
  }
  salvando.value = false
}

async function desfazerEntrada() {
  const l = atual.value
  const i = l?.inscricao
  if (!l || !i || !i.presente_em || salvando.value) return
  salvando.value = true
  erroAcao.value = ''
  const { error } = await supabase.from('academy_palestra_inscricoes').update({ presente_em: null }).eq('id', i.id)
  salvando.value = false
  if (error) {
    erroAcao.value = 'Não foi possível desfazer a entrada. Tente de novo.'
    return
  }
  if (l.confirmadaAqui) confirmadasNaSessao.value = Math.max(0, confirmadasNaSessao.value - 1)
  i.presente_em = null
  l.confirmadaAqui = false
  await focarResultado()
}

// ---- Câmera -----------------------------------------------------------------------------------
const leitor = useLeitorQr({
  repetirDepoisDe: 3000,
  aoLer: async (texto) => {
    navigator.vibrate?.(80)
    await verificar(texto, 'camera')
  }
})
const { video, ligada: cameraLigada, abrindo: cameraAbrindo, erro: erroCamera, pausar, retomar } = leitor

/** Sem câmera possível neste endereço/navegador (avisa antes de tentar). */
const motivoSemCamera = ref<ErroCamera | null>(null)
const mensagemCamera = computed(() => {
  const motivo = erroCamera.value ?? motivoSemCamera.value
  return motivo ? mensagemErroCamera(motivo) : ''
})

async function abrirCamera() {
  atual.value = null
  erroAcao.value = ''
  await leitor.abrir()
}

// Confirmar sozinho ao ler (desligado por padrão; fica salvo neste aparelho).
const CHAVE_AUTO = 'academy-verificar-auto'
const autoConfirmar = ref(false)
onMounted(() => {
  if (!window.isSecureContext) motivoSemCamera.value = 'https'
  else if (!navigator.mediaDevices?.getUserMedia) motivoSemCamera.value = 'sem-suporte'
  try {
    autoConfirmar.value = localStorage.getItem(CHAVE_AUTO) === '1'
  } catch { /* sem armazenamento: fica desligado */ }
})
watch(autoConfirmar, (ligado) => {
  try {
    localStorage.setItem(CHAVE_AUTO, ligado ? '1' : '0')
  } catch { /* sem armazenamento */ }
})

// ---- Próximo -------------------------------------------------------------------------------------
const textoDigitado = ref('')
const campoCodigo = ref<HTMLInputElement | null>(null)

const usandoCamera = computed(() => cameraLigada.value || cameraAbrindo.value || atual.value?.origem === 'camera')

async function proximo() {
  const origem = atual.value?.origem
  atual.value = null
  erroAcao.value = ''
  if (cameraLigada.value || cameraAbrindo.value) {
    // Espera o vídeo aparecer de novo (estava escondido atrás do resultado).
    await nextTick()
    retomar()
    return
  }
  if (origem === 'camera') {
    await leitor.abrir()
    return
  }
  textoDigitado.value = ''
  await nextTick()
  campoCodigo.value?.focus()
}

async function verificarDigitado() {
  const texto = textoDigitado.value.trim()
  if (!texto) return
  await verificar(texto, 'digitado')
  if (atual.value && atual.value.tipo !== 'codigo-invalido') textoDigitado.value = ''
}

function verDeNovo(l: Leitura) {
  void verificar(l.texto, l.origem, false)
}

function tentarDeNovo() {
  if (atual.value) verDeNovo(atual.value)
}

const visualAtual = computed(() => (atual.value ? visualDe(atual.value) : null))
const tomAtual = computed(() => (visualAtual.value ? TOM[visualAtual.value] : null))
const textosAtual = computed(() => (atual.value ? textosDe(atual.value) : null))
const avisoAtual = computed(() => (atual.value ? avisoDoDia(atual.value) : ''))
</script>

<template>
  <div class="mx-auto max-w-2xl space-y-5">
    <div>
      <h1 class="text-xl font-semibold">Verificar ingresso</h1>
      <p class="mt-1 text-sm text-muted-foreground">Leia o QR Code do ingresso com a câmera: o sistema confere na hora se ele é verdadeiro e de quem é.</p>
    </div>

    <section class="cartao-painel overflow-hidden" aria-label="Leitura do ingresso">
      <!-- Resultado -->
      <div v-if="atual && tomAtual && textosAtual" class="p-3 sm:p-5">
        <div
          ref="caixaResultado"
          tabindex="-1"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          class="rounded-2xl border-2 p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 sm:p-5"
          :class="tomAtual.caixa"
        >
          <div class="flex items-center gap-3">
            <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full" :class="tomAtual.selo" aria-hidden="true">
              <i class="fa-solid text-2xl" :class="tomAtual.icone" />
            </span>
            <div class="min-w-0">
              <p class="text-xl font-medium leading-tight" :class="tomAtual.titulo">{{ textosAtual.titulo }}</p>
              <p class="mt-0.5 text-sm" :class="tomAtual.texto">{{ textosAtual.texto }}</p>
            </div>
          </div>

          <template v-if="atual.inscricao">
            <p class="mt-5 break-words text-[1.75rem] font-medium leading-tight text-foreground sm:text-3xl">{{ atual.inscricao.nome }}</p>
            <dl class="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt class="text-xs text-muted-foreground">WhatsApp</dt>
                <dd class="mt-0.5 text-base">{{ formatarTelefone(atual.inscricao.whatsapp) }}</dd>
              </div>
              <div>
                <dt class="text-xs text-muted-foreground">Ingresso</dt>
                <dd class="mt-0.5 font-mono text-base tracking-wider">{{ atual.inscricao.ingresso ?? atual.codigo }}</dd>
              </div>
              <template v-if="atual.inscricao.palestra">
                <div class="sm:col-span-2">
                  <dt class="text-xs text-muted-foreground">Palestra</dt>
                  <dd class="mt-0.5 text-base">{{ atual.inscricao.palestra.titulo }}</dd>
                </div>
                <div class="sm:col-span-2">
                  <dt class="text-xs text-muted-foreground">Dia e horário</dt>
                  <dd class="mt-0.5 text-base">
                    {{ diaDaPalestra(atual.inscricao.palestra.data_hora, true) }} · {{ horarioDaPalestra(atual.inscricao.palestra) }}
                    <span v-if="atual.inscricao.palestra.local" class="block text-sm text-muted-foreground">{{ atual.inscricao.palestra.local }}</span>
                  </dd>
                </div>
              </template>
            </dl>
          </template>
          <p v-else-if="atual.codigo" class="mt-4 text-sm text-muted-foreground">
            Código: <span class="font-mono tracking-wider text-foreground">{{ atual.codigo }}</span>
          </p>
          <p v-else-if="atual.origem === 'camera'" class="mt-4 break-all text-xs text-muted-foreground">
            Conteúdo do QR Code: {{ atual.texto.length > 120 ? `${atual.texto.slice(0, 120)}…` : atual.texto }}
          </p>

          <p v-if="avisoAtual" class="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-500/50 bg-amber-500/15 px-3 py-2.5 text-sm text-amber-900 dark:text-amber-100">
            <i class="fa-solid fa-calendar-xmark mt-0.5 text-amber-600 dark:text-amber-300" aria-hidden="true" />
            <span>{{ avisoAtual }}</span>
          </p>

          <p v-if="visualAtual === 'confirmado' && atual.inscricao?.presente_em" class="mt-4 flex items-center gap-2 text-base text-emerald-800 dark:text-emerald-200">
            <i class="fa-solid fa-user-check" aria-hidden="true" />
            Entrada confirmada {{ quandoEntrou(atual.inscricao.presente_em) }}
          </p>
        </div>

        <p v-if="erroAcao" role="alert" class="mt-3 text-sm text-rose-600 dark:text-rose-400">{{ erroAcao }}</p>

        <div class="mt-4 grid gap-2">
          <button
            v-if="visualAtual === 'valido'"
            type="button"
            class="botao-grande bg-emerald-600 text-white hover:bg-emerald-700"
            :disabled="salvando"
            :aria-busy="salvando || undefined"
            @click="confirmarEntrada()"
          >
            <span v-if="salvando" class="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
            <i v-else class="fa-solid fa-user-check" aria-hidden="true" />
            Confirmar entrada
          </button>
          <button
            v-if="visualAtual === 'falha'"
            type="button"
            class="botao-grande bg-primary text-primary-foreground hover:bg-primary/90"
            :disabled="verificando"
            @click="tentarDeNovo"
          >
            <i class="fa-solid fa-rotate-right" aria-hidden="true" /> Tentar de novo
          </button>
          <button
            type="button"
            class="botao-grande"
            :class="visualAtual === 'valido' || visualAtual === 'falha'
              ? 'border border-border bg-card text-foreground hover:bg-muted'
              : 'bg-primary text-primary-foreground hover:bg-primary/90'"
            :disabled="salvando"
            @click="proximo"
          >
            <i class="fa-solid" :class="usandoCamera ? 'fa-qrcode' : 'fa-keyboard'" aria-hidden="true" />
            {{ usandoCamera ? 'Escanear o próximo' : 'Verificar outro código' }}
          </button>
          <button
            v-if="atual.tipo === 'ingresso' && atual.inscricao?.presente_em"
            type="button"
            class="mx-auto inline-flex h-11 items-center gap-2 rounded-lg px-3 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-60"
            :disabled="salvando"
            @click="desfazerEntrada"
          >
            <i class="fa-solid fa-rotate-left text-xs" aria-hidden="true" /> Desfazer entrada
          </button>
        </div>
      </div>

      <!-- Câmera (fica montada: continua ligada enquanto mostra o resultado e volta rápido) -->
      <div v-show="!atual && (cameraLigada || cameraAbrindo)" class="p-3 sm:p-5">
        <div class="relative mx-auto aspect-square w-full max-w-md overflow-hidden rounded-xl bg-black">
          <!-- Vídeo da câmera (sem áudio, sem legenda). -->
          <video ref="video" class="h-full w-full object-cover" muted playsinline autoplay aria-label="Imagem da câmera" />
          <!-- Mira -->
          <div class="pointer-events-none absolute inset-[15%] rounded-2xl shadow-[0_0_0_9999px_rgb(0_0_0/0.35)]" aria-hidden="true">
            <span class="absolute left-0 top-0 h-10 w-10 rounded-tl-2xl border-l-4 border-t-4 border-white" />
            <span class="absolute right-0 top-0 h-10 w-10 rounded-tr-2xl border-r-4 border-t-4 border-white" />
            <span class="absolute bottom-0 left-0 h-10 w-10 rounded-bl-2xl border-b-4 border-l-4 border-white" />
            <span class="absolute bottom-0 right-0 h-10 w-10 rounded-br-2xl border-b-4 border-r-4 border-white" />
            <span v-if="cameraLigada && !verificando" class="linha-mira absolute inset-x-4 h-0.5 rounded-full bg-violet-400 shadow-[0_0_12px_2px_rgb(167_139_250/0.8)]" />
          </div>
          <p class="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pb-3 pt-8 text-center text-sm text-white">
            Aponte para o QR Code do ingresso
          </p>
          <div v-if="cameraAbrindo || verificando" class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/60 text-sm text-white">
            <span class="h-8 w-8 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" />
            {{ verificando ? 'Verificando o ingresso...' : 'Abrindo a câmera...' }}
          </div>
        </div>
        <div class="mx-auto mt-3 flex max-w-md flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <PainelInterruptor v-model="autoConfirmar" rotulo="Confirmar a entrada ao ler" class="min-h-[44px]" />
          <AppButton variant="outline" class="h-11" @click="leitor.fechar()">
            <i class="fa-solid fa-video-slash text-xs text-violet-600 dark:text-violet-300" aria-hidden="true" /> Fechar câmera
          </AppButton>
        </div>
        <p v-if="autoConfirmar" class="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
          Ingresso válido de palestra de hoje entra sozinho. Os outros casos continuam pedindo confirmação.
        </p>
      </div>

      <!-- Começo: abrir a câmera -->
      <div v-if="!atual && !cameraLigada && !cameraAbrindo" class="flex flex-col items-center px-4 py-8 text-center sm:px-8 sm:py-10">
        <span class="flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-500/10 text-violet-600 dark:text-violet-300" aria-hidden="true">
          <i class="fa-solid fa-qrcode text-3xl" />
        </span>
        <p class="mt-4 max-w-sm text-sm text-muted-foreground">Abra a câmera e aponte para o QR Code do ingresso do participante.</p>
        <button type="button" class="botao-grande mt-5 max-w-sm bg-primary text-primary-foreground hover:bg-primary/90" @click="abrirCamera">
          <i class="fa-solid fa-camera" aria-hidden="true" /> Abrir câmera
        </button>
        <p v-if="mensagemCamera" role="alert" class="mt-4 max-w-sm rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-left text-sm text-amber-900 dark:text-amber-100">
          {{ mensagemCamera }}
        </p>
      </div>
    </section>

    <!-- Digitar o código -->
    <section class="cartao-painel p-4 sm:p-5" aria-label="Digitar o código do ingresso">
      <PainelSecaoTitulo icone="fa-keyboard" titulo="Digitar o código" texto="Se a câmera não funcionar: são 8 letras e números, embaixo do QR Code do ingresso." />
      <form class="mt-3 flex flex-col gap-2 sm:flex-row" @submit.prevent="verificarDigitado">
        <label for="codigo-ingresso" class="sr-only">Código do ingresso</label>
        <!-- text-base: no iPhone, letra menor que 16px faz a tela dar zoom ao tocar. -->
        <input
          id="codigo-ingresso"
          ref="campoCodigo"
          v-model="textoDigitado"
          type="text"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          maxlength="300"
          placeholder="Ex.: HK6QNRGU"
          class="h-12 min-w-0 flex-1 rounded-lg border border-border bg-secondary px-3 font-mono text-base uppercase tracking-wider placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
        >
        <AppButton type="submit" size="lg" :loading="verificando" :disabled="!textoDigitado.trim()">
          <i v-if="!verificando" class="fa-solid fa-magnifying-glass text-sm" aria-hidden="true" /> Verificar
        </AppButton>
      </form>
    </section>

    <!-- Histórico desta sessão -->
    <section v-if="historico.length" class="cartao-painel overflow-hidden" aria-labelledby="titulo-historico">
      <header class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border px-4 py-3 sm:px-5">
        <h2 id="titulo-historico" class="text-[15px] font-medium">Últimos lidos</h2>
        <span class="text-xs text-muted-foreground">
          {{ confirmadasNaSessao === 1 ? '1 entrada confirmada' : `${confirmadasNaSessao} entradas confirmadas` }} nesta tela
        </span>
      </header>
      <ul class="divide-y divide-border">
        <li v-for="l in historico" :key="l.chave">
          <button
            type="button"
            class="flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500 disabled:opacity-60 sm:px-5"
            :class="{ 'bg-violet-500/[0.06]': l.chave === atual?.chave }"
            :disabled="verificando || salvando"
            :aria-label="`Conferir de novo: ${quemDe(l)} (${textosDe(l).curto})`"
            @click="verDeNovo(l)"
          >
            <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border" :class="TOM[visualDe(l)].etiqueta" aria-hidden="true">
              <i class="fa-solid text-sm" :class="TOM[visualDe(l)].icone" />
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate">{{ quemDe(l) }}</span>
              <span class="block truncate text-xs text-muted-foreground">
                {{ l.inscricao?.palestra?.titulo ?? (l.origem === 'camera' ? 'Lido pela câmera' : 'Digitado') }} · {{ horaDe(l.lidoEm) }}
              </span>
            </span>
            <span class="shrink-0 rounded-full border px-2 py-0.5 text-[11px]" :class="TOM[visualDe(l)].etiqueta">{{ textosDe(l).curto }}</span>
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
/* Botões grandes da porta (fáceis de tocar com o celular na mão). */
.botao-grande {
  @apply inline-flex h-14 w-full items-center justify-center gap-2.5 rounded-xl px-5 text-base font-normal transition-[color,background-color,border-color,transform] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-60;
}
.botao-grande:active:not(:disabled) {
  transform: scale(0.98);
}

/* Linha que corre dentro da mira enquanto a câmera procura o QR Code. */
.linha-mira {
  top: 8%;
  animation: varrer 2.4s ease-in-out infinite;
}
@keyframes varrer {
  0%,
  100% {
    top: 8%;
  }
  50% {
    top: 92%;
  }
}
@media (prefers-reduced-motion: reduce) {
  .botao-grande:active:not(:disabled) {
    transform: none;
  }
  .linha-mira {
    display: none;
  }
}
</style>
