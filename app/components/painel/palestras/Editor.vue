<script setup lang="ts">
import { APP } from '~/constants/app'
import { origemDosFormularios } from '~/components/painel/formularios/LinkCurto.vue'

// Cadastro e edição de palestra (<PainelPalestrasEditor v-model :palestra
// :rascunho @salvo />), em abas:
// Palestra (título, palestrantes do cadastro, descrição, gratuita ou paga com
// o valor, data, hora, duração, vagas e local) · Inscrição (campos extras a captar, nome e WhatsApp fixos, e o
// link do grupo, que aparece junto com o ingresso) ·
// Link e aparência (link curto, inscrições abertas, cor e WhatsApp para
// dúvidas). Com `rascunho` (montado pela IA), abre preenchido para a equipe
// conferir. Ao salvar com erro, abre a aba onde está o problema.
// Palestra que já aconteceu: data, hora e duração ficam travadas (registro);
// para uma nova data, cria-se uma nova palestra (o banco também trava).
const aberto = defineModel<boolean>({ default: false })
const props = withDefaults(defineProps<{
  palestra: Palestra | null
  rascunho?: RascunhoPalestra | null
}>(), { rascunho: null })
const emit = defineEmits<{ salvo: [palestra: Palestra] }>()

const supabase = useSupabase()

type CampoErro = 'titulo' | 'palestrante' | 'descricao' | 'valor' | 'dia' | 'hora' | 'vagas' | 'local' | 'endereco' | 'linkMapa' | 'campos' | 'linkGrupo' | 'codigo' | 'whatsapp'
type Aba = 'palestra' | 'inscricao' | 'link'
const ABAS: { valor: Aba, titulo: string, icone: string, campos: CampoErro[] }[] = [
  { valor: 'palestra', titulo: 'Palestra', icone: 'fa-microphone-lines', campos: ['titulo', 'palestrante', 'descricao', 'valor', 'dia', 'hora', 'vagas', 'local', 'endereco', 'linkMapa'] },
  { valor: 'inscricao', titulo: 'Inscrição', icone: 'fa-list-check', campos: ['campos', 'linkGrupo'] },
  { valor: 'link', titulo: 'Link e aparência', icone: 'fa-link', campos: ['codigo', 'whatsapp'] }
]
const aba = ref<Aba>('palestra')
const idAbas = useId()
const idDescricao = useId()
const idCodigo = useId()

/** Setas esquerda/direita trocam de aba (padrão de abas acessíveis). */
function teclarAba(evento: KeyboardEvent) {
  if (evento.key !== 'ArrowRight' && evento.key !== 'ArrowLeft') return
  evento.preventDefault()
  const i = ABAS.findIndex(a => a.valor === aba.value)
  const proxima = ABAS[(i + (evento.key === 'ArrowRight' ? 1 : ABAS.length - 1)) % ABAS.length]!
  aba.value = proxima.valor
  nextTick(() => document.getElementById(`${idAbas}-aba-${proxima.valor}`)?.focus())
}

/** Nome e WhatsApp: sempre no primeiro passo (não dá para tirar). */
const CAMPOS_FIXOS: { rotulo: string, tipo: TipoCampo }[] = [
  { rotulo: 'Seu nome', tipo: 'nome' },
  { rotulo: 'Seu WhatsApp', tipo: 'whatsapp' }
]

const DURACOES = [
  { valor: '30', rotulo: '30 minutos' },
  { valor: '45', rotulo: '45 minutos' },
  { valor: '60', rotulo: '1 hora' },
  { valor: '90', rotulo: '1h30' },
  { valor: '120', rotulo: '2 horas' },
  { valor: '150', rotulo: '2h30' },
  { valor: '180', rotulo: '3 horas' },
  { valor: '240', rotulo: '4 horas' },
  { valor: '480', rotulo: '8 horas (dia todo)' }
]

interface Dados {
  titulo: string
  /** Na ordem em que aparecem; sem id = novo (entra no cadastro ao salvar). */
  palestrantes: PalestranteEscolhido[]
  descricao: string
  /** DD/MM/AAAA */
  dia: string
  /** HH:MM */
  hora: string
  /** Minutos ("" = não informar). */
  duracao: string
  vagas: string
  /** Paga: a inscrição vai para o pagamento no Asaas (Pix ou cartão). */
  paga: boolean
  /** Valor da inscrição ("10" ou "10,50"). */
  valor: string
  local: string
  endereco: string
  linkMapa: string
  campos: CampoFormulario[]
  /** Link do grupo da palestra (aparece com o ingresso). */
  linkGrupo: string
  codigo: string
  ativo: boolean
  cor: string
  cor2: string
  whatsapp: string
}

const OPCOES_VALOR = [
  { paga: false, titulo: 'Gratuita', texto: 'Inscrição sem pagamento, com o selo “Palestra gratuita”.', icone: 'fa-gift', cor: 'text-emerald-600 dark:text-emerald-400' },
  { paga: true, titulo: 'Paga', texto: 'Pix ou cartão pelo Asaas; o ingresso sai depois do pagamento.', icone: 'fa-ticket', cor: 'text-violet-600 dark:text-violet-300' }
] as const

function emBranco(): Dados {
  return {
    titulo: '', palestrantes: [], descricao: '', dia: '', hora: '19:00', duracao: '120', vagas: '',
    paga: false, valor: '', local: '', endereco: '', linkMapa: '', campos: [], linkGrupo: '', codigo: '', ativo: true,
    cor: APARENCIA_PALESTRA.cor, cor2: '', whatsapp: ''
  }
}

const f = ref<Dados>(emBranco())
/** Já aconteceu (ao abrir): data, hora e duração travadas. */
const encerrada = ref(false)
const tentou = ref(false)
const salvando = ref(false)
const erroGeral = ref('')
const erroCodigoBanco = ref('')
/** Novo cadastro: o link acompanha o título até a pessoa mexer nele. */
const codigoMexido = ref(false)

const opcoesDuracao = computed(() => {
  const atual = f.value.duracao
  if (!atual || DURACOES.some(d => d.valor === atual)) return DURACOES
  return [...DURACOES, { valor: atual, rotulo: textoDuracao(Number(atual)) }].sort((a, b) => Number(a.valor) - Number(b.valor))
})

/** "AAAA-MM-DD" -> "DD/MM/AAAA". */
function paraDigitado(dia: string | null | undefined): string {
  if (!dia || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return ''
  const [a, m, d] = dia.split('-')
  return `${d}/${m}/${a}`
}
/** "DD/MM/AAAA" -> "AAAA-MM-DD" (só se existir). */
function doDigitado(texto: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim())
  if (!m) return null
  const dia = `${m[3]}-${m[2]}-${m[1]}`
  return dataHoraDaPalestra(dia, '12:00') ? dia : null
}

/** "IA no dia a dia" -> "ia-no-dia-a-dia" (link curto). */
function codigoDoTitulo(titulo: string): string {
  return titulo.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '')
}

watch(aberto, (agora) => {
  if (!agora) return
  aba.value = 'palestra'
  tentou.value = false
  erroGeral.value = ''
  erroCodigoBanco.value = ''
  const p = props.palestra
  const r = props.rascunho
  encerrada.value = !!p && fimDaPalestra(p).getTime() <= Date.now()
  if (p) {
    const partes = partesDaDataHora(p.data_hora)
    f.value = {
      titulo: p.titulo,
      palestrantes: p.palestrante && !p.palestrantes?.length ? [{ id: null, nome: p.palestrante, sobre: '' }] : [],
      descricao: p.descricao ?? '',
      dia: paraDigitado(partes?.dia),
      hora: partes?.hora ?? '',
      duracao: p.duracao_min ? String(p.duracao_min) : '',
      vagas: p.vagas ? String(p.vagas) : '',
      paga: p.valor !== null,
      valor: p.valor !== null ? Number(p.valor).toFixed(2).replace('.', ',') : '',
      local: p.local ?? '',
      endereco: p.endereco ?? '',
      linkMapa: p.link_mapa ?? '',
      campos: camposDaPalestra(p.campos),
      linkGrupo: p.link_grupo ?? '',
      codigo: p.codigo,
      ativo: p.ativo,
      cor: p.aparencia.cor ?? APARENCIA_PALESTRA.cor,
      cor2: p.aparencia.cor2 ?? '',
      whatsapp: p.aparencia.whatsapp ? formatarTelefone(p.aparencia.whatsapp) : ''
    }
    codigoMexido.value = true
    if (p.palestrantes?.length) void carregarPalestrantes(p.palestrantes)
  } else if (r) {
    const base = emBranco()
    f.value = {
      ...base,
      titulo: r.titulo,
      // Nome que a IA entendeu: se já estiver no cadastro, usa o de lá ao salvar.
      palestrantes: r.palestrante ? [{ id: null, nome: r.palestrante, sobre: '' }] : [],
      descricao: r.descricao ?? '',
      dia: paraDigitado(r.data),
      hora: r.hora ?? '',
      duracao: r.duracao_min ? String(r.duracao_min) : base.duracao,
      vagas: r.vagas ? String(r.vagas) : '',
      local: r.local ?? '',
      endereco: r.endereco ?? '',
      linkMapa: r.endereco && r.local !== 'Online' ? linkDoMapa(r.endereco) : '',
      campos: camposDaPalestra(r.campos),
      linkGrupo: r.link_grupo ?? '',
      codigo: codigoDoTitulo(r.titulo),
      cor: r.cor ?? base.cor
    }
    codigoMexido.value = false
  } else {
    f.value = emBranco()
    codigoMexido.value = false
  }
}, { immediate: true })

/** Palestrantes da palestra (pelos ids, na ordem dela). */
async function carregarPalestrantes(ids: string[]) {
  const { data } = await supabase.from('academy_palestrantes').select('id, nome, sobre').in('id', ids)
  const porId = new Map(((data ?? []) as Palestrante[]).map(p => [p.id, p]))
  f.value.palestrantes = ids.flatMap((i) => {
    const p = porId.get(i)
    return p ? [{ id: p.id, nome: p.nome, sobre: p.sobre ?? '', sobreOriginal: p.sobre }] : []
  })
}

watch(() => f.value.titulo, (titulo) => {
  if (!props.palestra && !codigoMexido.value) f.value.codigo = codigoDoTitulo(titulo)
})

function digitarCodigo(valor: string) {
  codigoMexido.value = true
  erroCodigoBanco.value = ''
  f.value.codigo = valor.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, 40)
}

/** Link de busca do Google Maps para um endereço. */
function linkDoMapa(endereco: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco.trim())}`
}

function usarEscola() {
  f.value.local = APP.nome
  f.value.endereco = `${APP.local.endereco} · ${APP.local.cidade}`
  f.value.linkMapa = linkDoMapa(`${APP.local.endereco.replace(' · ', ', ')}, ${APP.local.cidade.replace('/', ' - ')}, ${APP.local.cep}`)
}

/** Liga o degradê com uma 2ª cor que combina com a 1ª (ou desliga). */
function usarDegrade(sim: boolean) {
  f.value.cor2 = sim ? (DEGRADES_FORMULARIO.find(d => d.cor === f.value.cor)?.cor2 ?? (f.value.cor === '#db2777' ? '#7c3aed' : '#db2777')) : ''
}

function usarEnderecoNoMapa() {
  if (f.value.endereco.trim()) f.value.linkMapa = linkDoMapa(f.value.endereco)
}

// ---- Conferência ----------------------------------------------------------------------
const dataHora = computed(() => {
  const dia = doDigitado(f.value.dia)
  return dia ? dataHoraDaPalestra(dia, f.value.hora) : null
})

function validar(): Partial<Record<CampoErro, string>> {
  const e: Partial<Record<CampoErro, string>> = {}
  const d = f.value
  const texto = (v: string) => v.trim().replace(/\s+/g, ' ')
  const titulo = texto(d.titulo)
  if (titulo.length < 2 || titulo.length > 160) e.titulo = titulo ? 'Use de 2 a 160 caracteres.' : 'Escreva o título da palestra.'
  const nomeRuim = d.palestrantes.find(p => texto(p.nome).length < 2 || texto(p.nome).length > 120)
  if (nomeRuim) e.palestrante = 'Cada palestrante precisa de um nome com 2 a 120 caracteres.'
  else if (d.palestrantes.some(p => p.sobre.trim() && (p.sobre.trim().length < 2 || p.sobre.trim().length > 300))) e.palestrante = 'O “quem é” de cada palestrante vai de 2 a 300 caracteres.'
  if (d.descricao.length > 2000) e.descricao = 'Use até 2.000 caracteres.'
  if (d.paga) {
    const valor = lerValorPalestra(d.valor)
    if (valor === null) e.valor = d.valor.trim() ? 'Valor inválido. Ex.: 10 ou 10,50.' : 'Informe o valor da inscrição.'
    else if (valor < VALOR_MINIMO_PALESTRA) e.valor = 'O mínimo para cobrar pelo Asaas é R$ 5,00.'
    else if (valor > VALOR_MAXIMO_PALESTRA) e.valor = 'Até R$ 100.000,00.'
  }
  if (!d.dia.trim()) e.dia = 'Escolha o dia.'
  else if (!doDigitado(d.dia)) e.dia = 'Data inválida.'
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.hora)) e.hora = d.hora ? 'Hora inválida.' : 'Informe a hora.'
  // Palestra nova não pode começar no passado (editar uma antiga pode).
  if (!e.dia && !e.hora && !props.palestra && dataHora.value && new Date(dataHora.value) < new Date()) e.dia = 'Essa data e hora já passaram.'
  if (encerrada.value && props.palestra && dataHora.value && new Date(dataHora.value).getTime() !== new Date(props.palestra.data_hora).getTime()) e.dia = 'Esta palestra já aconteceu: a data não muda. Crie uma nova palestra.'
  if (d.vagas.trim()) {
    const n = Number(d.vagas)
    if (!Number.isInteger(n) || n < 1 || n > 100000) e.vagas = 'De 1 a 100.000 (vazio = sem limite).'
  }
  const local = texto(d.local)
  if (local && (local.length < 2 || local.length > 160)) e.local = 'Use de 2 a 160 caracteres.'
  const endereco = texto(d.endereco)
  if (endereco && (endereco.length < 2 || endereco.length > 300)) e.endereco = 'Use de 2 a 300 caracteres.'
  const link = d.linkMapa.trim()
  if (link && (!/^https:\/\/\S+$/i.test(link) || link.length > 500)) e.linkMapa = 'O link precisa começar com https://'
  if (d.campos.some(c => !c.rotulo.trim())) e.campos = 'Tem campo sem pergunta: escreva a pergunta ou remova o campo.'
  const grupo = d.linkGrupo.trim()
  if (grupo && (!/^https:\/\/\S+$/i.test(grupo) || grupo.length > 500)) e.linkGrupo = 'Cole o link do convite, começando com https:// (ex.: https://chat.whatsapp.com/...).'
  if (!CODIGO_FORMULARIO.test(d.codigo)) e.codigo = 'Use de 3 a 40 letras minúsculas, números e hífen (sem hífen nas pontas).'
  else if (erroCodigoBanco.value) e.codigo = erroCodigoBanco.value
  const whats = d.whatsapp.replace(/\D/g, '')
  if (whats && !/^[1-9]{2}9?\d{8}$/.test(whats)) e.whatsapp = 'DDD + número. Ex.: (11) 91234-5678.'
  return e
}

const erros = computed(() => (tentou.value ? validar() : {}))
const abaTemErro = (a: (typeof ABAS)[number]) => a.campos.some(c => erros.value[c])

const resumoData = computed(() => (dataHora.value
  ? `${diaDaPalestra(dataHora.value)}, ${horarioDaPalestra({ data_hora: dataHora.value, duracao_min: f.value.duracao ? Number(f.value.duracao) : null })}`
  : ''))

const prefixoLink = computed(() => `${origemDosFormularios().replace(/^https?:\/\//, '')}/p/`)

// ---- Salvar --------------------------------------------------------------------------------
/**
 * Garante os palestrantes no cadastro e devolve os ids na ordem: cria os novos
 * (se o nome já existir, usa o que está lá) e salva o "quem é" que mudou.
 * Falhou: null.
 */
async function salvarPalestrantes(lista: PalestranteEscolhido[]): Promise<string[] | null> {
  const ids: string[] = []
  for (const p of lista) {
    const nome = p.nome.trim().replace(/\s+/g, ' ')
    const sobre = p.sobre.trim().replace(/\s+/g, ' ') || null
    if (p.id) {
      if ((p.sobreOriginal ?? null) !== sobre) {
        const { error } = await supabase.from('academy_palestrantes').update({ sobre, atualizado_em: new Date().toISOString() }).eq('id', p.id)
        if (error) return null
      }
      ids.push(p.id)
      continue
    }
    const { data, error } = await supabase.from('academy_palestrantes').insert({ nome, sobre }).select('id').single()
    if (data) {
      ids.push((data as { id: string }).id)
      continue
    }
    if (error?.code !== '23505') return null
    // Já existe com esse nome: usa o do cadastro (e completa o "quem é", se veio).
    const { data: todos } = await supabase.from('academy_palestrantes').select('id, nome, sobre')
    const achado = ((todos ?? []) as Palestrante[]).find(t => t.nome.trim().toLowerCase() === nome.toLowerCase())
    if (!achado) return null
    if (sobre && !achado.sobre) await supabase.from('academy_palestrantes').update({ sobre }).eq('id', achado.id)
    ids.push(achado.id)
  }
  return [...new Set(ids)]
}

async function salvar() {
  tentou.value = true
  erroGeral.value = ''
  const e = validar()
  const comErro = ABAS.find(a => a.campos.some(c => e[c]))
  if (comErro) {
    aba.value = comErro.valor
    return
  }
  const d = f.value
  const texto = (v: string) => v.trim().replace(/\s+/g, ' ') || null
  const aparencia = normalizarAparencia({
    ...(props.palestra?.aparencia ?? {}),
    cor: d.cor,
    cor2: d.cor2 || undefined,
    whatsapp: d.whatsapp.replace(/\D/g, '') || undefined
  })
  if (!d.cor2) delete aparencia.cor2
  if (!d.whatsapp.trim()) delete aparencia.whatsapp
  salvando.value = true
  const ids = await salvarPalestrantes(d.palestrantes)
  if (!ids) {
    salvando.value = false
    erroGeral.value = 'Não foi possível salvar os palestrantes. Tente de novo.'
    return
  }
  const linha = {
    titulo: texto(d.titulo),
    palestrante: textoPalestrantes(d.palestrantes.map(p => p.nome)),
    palestrantes: ids,
    descricao: d.descricao.trim() || null,
    data_hora: dataHora.value,
    duracao_min: d.duracao ? Number(d.duracao) : null,
    vagas: d.vagas.trim() ? Number(d.vagas) : null,
    valor: d.paga ? lerValorPalestra(d.valor) : null,
    local: texto(d.local),
    endereco: texto(d.endereco),
    link_mapa: d.linkMapa.trim() || null,
    link_grupo: d.linkGrupo.trim() || null,
    campos: camposDaPalestra(d.campos),
    codigo: d.codigo,
    ativo: d.ativo,
    aparencia,
    // Já aconteceu: data e duração como estavam (o banco recusa mudar).
    ...(encerrada.value && props.palestra ? { data_hora: props.palestra.data_hora, duracao_min: props.palestra.duracao_min } : {})
  }

  const { data, error } = props.palestra
    ? await supabase.from('academy_palestras').update({ ...linha, atualizado_em: new Date().toISOString() }).eq('id', props.palestra.id).select().single()
    : await supabase.from('academy_palestras').insert(linha).select().single()
  salvando.value = false
  if (error) {
    if (error.code === '23505' && `${error.message} ${error.details}`.includes('codigo')) {
      erroCodigoBanco.value = 'Esse link já está em uso em outra palestra. Escolha outro.'
      aba.value = 'link'
      return
    }
    if (error.message?.includes('palestra_encerrada')) {
      erroGeral.value = 'Esta palestra já aconteceu: a data não pode mudar. Para uma nova data, crie uma nova palestra.'
      return
    }
    erroGeral.value = 'Não foi possível salvar. Confira os dados e tente de novo.'
    return
  }
  emit('salvo', data as Palestra)
  aberto.value = false
}
</script>

<template>
  <AppModal v-model="aberto" :titulo="palestra ? 'Editar palestra' : 'Nova palestra'" largura="2xl" :travado="salvando">
    <template #abas>
      <div role="tablist" aria-label="Partes do cadastro da palestra" class="-mb-px flex gap-1 overflow-x-auto" @keydown="teclarAba">
        <button
          v-for="a in ABAS"
          :id="`${idAbas}-aba-${a.valor}`"
          :key="a.valor"
          type="button"
          role="tab"
          :aria-selected="aba === a.valor"
          :aria-controls="`${idAbas}-painel-${a.valor}`"
          :tabindex="aba === a.valor ? 0 : -1"
          class="relative inline-flex h-11 shrink-0 items-center gap-2 border-b-2 px-3.5 text-sm transition-colors"
          :class="aba === a.valor
            ? 'border-violet-500 text-foreground'
            : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'"
          @click="aba = a.valor"
        >
          <i class="fa-solid text-[13px]" :class="[a.icone, aba === a.valor ? 'text-violet-600 dark:text-violet-300' : '']" aria-hidden="true" />
          {{ a.titulo }}
          <span v-if="a.valor === 'inscricao'" class="rounded-full bg-muted px-1.5 text-[11px] tabular-nums text-muted-foreground">{{ f.campos.length + 2 }}</span>
          <span v-if="abaTemErro(a)" class="h-1.5 w-1.5 rounded-full bg-red-500" aria-hidden="true" />
          <span v-if="abaTemErro(a)" class="sr-only">(tem campo para corrigir)</span>
        </button>
      </div>
    </template>

    <form id="form-palestra" novalidate class="min-h-[min(30rem,calc(100dvh-16rem))]" @submit.prevent="salvar">
      <!-- Montada pela IA: lembrete para conferir -->
      <div
        v-if="rascunho && !palestra"
        class="mb-5 flex items-start gap-3 rounded-xl border border-violet-500/25 bg-gradient-to-br from-violet-500/[0.08] to-fuchsia-500/[0.06] px-4 py-3 text-sm"
      >
        <i class="fa-solid fa-wand-magic-sparkles mt-0.5 text-violet-600 dark:text-violet-300" aria-hidden="true" />
        <div class="min-w-0">
          <p class="text-violet-900 dark:text-violet-100">A IA montou a palestra. Confira a data, a hora e o local antes de salvar.</p>
          <p v-if="rascunho.explicacao" class="mt-0.5 text-xs text-muted-foreground">{{ rascunho.explicacao }}</p>
        </div>
      </div>

      <!-- Aba Palestra -->
      <div
        v-show="aba === 'palestra'"
        :id="`${idAbas}-painel-palestra`"
        role="tabpanel"
        :aria-labelledby="`${idAbas}-aba-palestra`"
        class="grid gap-6 lg:grid-cols-2 lg:gap-8"
      >
        <section class="space-y-3.5">
          <PainelSecaoTitulo icone="fa-microphone-lines" titulo="Palestra" texto="O que aparece no link de inscrição e no ingresso." />
          <AppInput v-model="f.titulo" label="Título" placeholder="Ex.: Inteligência Artificial no dia a dia" :maxlength="160" :erro="erros.titulo" />
          <PainelPalestrasPalestrantes v-model="f.palestrantes" :erro="erros.palestrante" />
          <div>
            <label :for="idDescricao" class="mb-1.5 block text-sm text-muted-foreground">Descrição (opcional)</label>
            <textarea
              :id="idDescricao"
              v-model="f.descricao"
              rows="5"
              maxlength="2000"
              placeholder="O que a pessoa vai aprender e para quem é a palestra."
              class="w-full resize-y rounded-lg border bg-secondary px-3 py-2.5 text-sm leading-relaxed placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              :class="erros.descricao ? 'border-destructive' : 'border-border'"
            />
            <p v-if="erros.descricao" class="mt-1.5 text-xs text-red-600 dark:text-red-400">{{ erros.descricao }}</p>
          </div>

          <!-- Gratuita ou paga -->
          <div class="space-y-3 border-t border-border pt-4">
            <PainelSecaoTitulo icone="fa-ticket" titulo="Valor da inscrição" texto="Gratuita segue como sempre. Paga leva a pessoa ao pagamento no Asaas." />
            <div class="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Valor da inscrição">
              <label
                v-for="opcao in OPCOES_VALOR"
                :key="String(opcao.paga)"
                class="flex cursor-pointer flex-col gap-1 rounded-lg border p-2.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-500/50"
                :class="f.paga === opcao.paga ? 'border-violet-500 bg-violet-500/10' : 'border-border bg-card hover:border-violet-400/60'"
              >
                <span class="flex items-center gap-2">
                  <input v-model="f.paga" type="radio" name="palestra-valor" :value="opcao.paga" class="h-3.5 w-3.5 shrink-0 cursor-pointer accent-violet-500">
                  <i class="fa-solid text-[12px]" :class="[opcao.icone, opcao.cor]" aria-hidden="true" />
                  {{ opcao.titulo }}
                </span>
                <span class="text-xs leading-snug text-muted-foreground">{{ opcao.texto }}</span>
              </label>
            </div>
            <template v-if="f.paga">
              <AppInput
                v-model="f.valor"
                label="Valor (R$)"
                placeholder="Ex.: 10,00"
                inputmode="decimal"
                autocomplete="off"
                :maxlength="12"
                class="sm:max-w-[14rem]"
                :erro="erros.valor"
              />
              <p class="text-xs leading-relaxed text-muted-foreground">
                A pessoa responde as perguntas, informa o CPF e paga com Pix ou cartão. O ingresso (e o comprovante) sai assim que o pagamento é aprovado. Mínimo de R$ 5,00; o Asaas desconta a taxa dele de cada pagamento.
              </p>
            </template>
          </div>
        </section>

        <section class="space-y-3.5 border-t border-border pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          <PainelSecaoTitulo icone="fa-calendar-days" titulo="Quando e onde" texto="As inscrições fecham sozinhas quando a palestra termina." />
          <!-- Já aconteceu: a data fica como registro -->
          <div v-if="encerrada" class="rounded-xl border border-amber-500/30 bg-amber-500/[0.07] px-3.5 py-3 text-sm">
            <p class="flex items-center gap-2 text-foreground">
              <i class="fa-solid fa-lock text-[12px] text-amber-600 dark:text-amber-400" aria-hidden="true" />
              {{ resumoData }}
            </p>
            <p class="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Esta palestra já aconteceu: a data, a hora e a duração ficam travadas para servir de registro. Para uma nova data, crie uma nova palestra.
            </p>
            <p v-if="erros.dia" class="mt-1.5 text-xs text-red-600 dark:text-red-400">{{ erros.dia }}</p>
          </div>
          <div class="grid gap-3.5 sm:grid-cols-2">
            <template v-if="!encerrada">
              <PainelDataPicker v-model="f.dia" label="Dia" :erro="erros.dia" />
              <AppInput v-model="f.hora" type="time" label="Hora de começo" :erro="erros.hora" />
              <AppSelect v-model="f.duracao" label="Duração" :opcoes="opcoesDuracao" placeholder="Não informar" permitir-vazio />
            </template>
            <AppInput v-model="f.vagas" label="Vagas (opcional)" placeholder="Sem limite" inputmode="numeric" :maxlength="6" :erro="erros.vagas" />
          </div>
          <p v-if="resumoData && !encerrada" class="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            <i class="fa-regular fa-calendar text-violet-600 dark:text-violet-300" aria-hidden="true" />
            {{ resumoData }}
          </p>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span class="text-sm text-muted-foreground">Local</span>
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs text-violet-700 transition-colors hover:bg-violet-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/50 dark:text-violet-300"
              @click="usarEscola"
            >
              <i class="fa-solid fa-school text-[11px]" aria-hidden="true" /> Usar o endereço da escola
            </button>
          </div>
          <AppInput v-model="f.local" label="Nome do local (opcional)" placeholder="Ex.: Agzap Academy ou Online" :maxlength="160" :erro="erros.local" />
          <AppInput v-model="f.endereco" label="Endereço (opcional)" placeholder="Rua, número, bairro e cidade" :maxlength="300" :erro="erros.endereco" />
          <div class="relative">
            <AppInput v-model="f.linkMapa" label="Link do mapa (opcional)" placeholder="https://maps.google.com/..." :maxlength="500" :erro="erros.linkMapa" />
            <button
              type="button"
              class="absolute right-0 top-0 inline-flex h-5 items-center gap-1.5 rounded-md px-1.5 text-xs text-violet-700 transition-colors hover:bg-violet-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/50 disabled:cursor-not-allowed disabled:opacity-50 dark:text-violet-300"
              :disabled="!f.endereco.trim()"
              :title="f.endereco.trim() ? 'Montar o link do Google Maps pelo endereço' : 'Escreva o endereço primeiro'"
              @click="usarEnderecoNoMapa"
            >
              <i class="fa-solid fa-map-location-dot text-[11px]" aria-hidden="true" /> Gerar pelo endereço
            </button>
          </div>
          <p class="text-xs text-muted-foreground">Com o link, a página mostra o botão “Abrir no mapa”.</p>
        </section>
      </div>

      <!-- Aba Inscrição -->
      <div
        v-show="aba === 'inscricao'"
        :id="`${idAbas}-painel-inscricao`"
        role="tabpanel"
        :aria-labelledby="`${idAbas}-aba-inscricao`"
        class="grid gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:gap-8"
      >
        <section class="space-y-3.5">
          <PainelSecaoTitulo icone="fa-list-check" titulo="O que captar" texto="Nome e WhatsApp vêm sempre primeiro. Ao passar deles, a inscrição já fica salva como “começou”." />
          <ol class="space-y-2">
            <li v-for="(fixo, i) in CAMPOS_FIXOS" :key="fixo.tipo" class="flex items-center gap-2.5 rounded-xl border border-dashed border-border bg-muted/30 px-3 py-2.5 text-sm">
              <span class="w-4 shrink-0 text-center text-xs tabular-nums text-muted-foreground">{{ i + 1 }}</span>
              <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-300">
                <PainelFormulariosIconeTipo :tipo="fixo.tipo" class="text-[12px]" />
              </span>
              <span class="min-w-0 flex-1">
                {{ fixo.rotulo }} <span class="text-rose-600 dark:text-rose-400">*</span>
                <span class="block text-xs text-muted-foreground">Fixo, no primeiro passo</span>
              </span>
              <i class="fa-solid fa-lock text-[11px] text-muted-foreground/70" aria-hidden="true" />
            </li>
          </ol>
          <p class="text-xs leading-relaxed text-muted-foreground">
            Depois vêm os campos ao lado, um por vez. No fim, a pessoa recebe o ingresso com QR Code para baixar no celular.
          </p>

          <div class="space-y-3 border-t border-border pt-4">
            <PainelSecaoTitulo icone="fa-users" titulo="Grupo da palestra" texto="Ao terminar a inscrição, junto com o QR Code, a pessoa vê o botão “Entrar no grupo”." />
            <AppInput
              v-model="f.linkGrupo"
              label="Link do grupo (opcional)"
              placeholder="https://chat.whatsapp.com/..."
              inputmode="url"
              autocomplete="off"
              :maxlength="500"
              :erro="erros.linkGrupo"
            />
            <p class="-mt-1 text-xs leading-relaxed text-muted-foreground">
              No WhatsApp: abra o grupo, toque no nome dele, “Convidar via link” e copie. Só quem concluiu a inscrição vê o link.
            </p>
          </div>
        </section>
        <section class="min-w-0 space-y-3">
          <p v-if="erros.campos" role="alert" class="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">{{ erros.campos }}</p>
          <PainelFormulariosConstrutor
            v-model="f.campos"
            :tipos="TIPOS_CAMPO_PALESTRA"
            :maximo="MAX_CAMPOS_PALESTRA"
            texto-vazio="Só nome e WhatsApp. Para captar mais (e-mail, cidade, profissão...), use “Adicionar campo”."
          />
        </section>
      </div>

      <!-- Aba Link e aparência -->
      <div
        v-show="aba === 'link'"
        :id="`${idAbas}-painel-link`"
        role="tabpanel"
        :aria-labelledby="`${idAbas}-aba-link`"
        class="grid gap-6 lg:grid-cols-2 lg:gap-8"
      >
        <section class="space-y-4">
          <PainelSecaoTitulo icone="fa-link" titulo="Link de inscrição" texto="Para divulgar no Instagram, no WhatsApp ou em anúncios." />
          <div>
            <label :for="idCodigo" class="mb-1.5 block text-sm text-muted-foreground">Link curto</label>
            <div
              class="flex h-11 items-stretch overflow-hidden rounded-lg border bg-secondary focus-within:ring-2"
              :class="erros.codigo ? 'border-destructive focus-within:ring-destructive/50' : 'border-border focus-within:ring-primary/50'"
            >
              <span class="hidden max-w-[55%] items-center truncate border-r border-border bg-muted/60 px-3 text-sm text-muted-foreground sm:flex">{{ prefixoLink }}</span>
              <input
                :id="idCodigo"
                :value="f.codigo"
                type="text"
                maxlength="40"
                autocomplete="off"
                spellcheck="false"
                placeholder="ia-no-dia-a-dia"
                class="min-w-0 flex-1 bg-transparent px-3 text-sm text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-none"
                :aria-invalid="erros.codigo ? true : undefined"
                @input="digitarCodigo(($event.target as HTMLInputElement).value)"
              >
            </div>
            <p v-if="erros.codigo" class="mt-1.5 text-xs text-red-600 dark:text-red-400" role="alert">{{ erros.codigo }}</p>
            <p v-else-if="palestra && f.codigo !== palestra.codigo" class="mt-1.5 text-xs text-amber-700 dark:text-amber-300">
              Ao salvar, o link antigo (/p/{{ palestra.codigo }}) para de funcionar. Os ingressos já emitidos continuam valendo.
            </p>
            <p v-else class="mt-1.5 text-xs text-muted-foreground">Letras minúsculas, números e hífen.</p>
          </div>
          <div class="flex items-start justify-between gap-4 rounded-xl border border-border px-4 py-3">
            <div>
              <p class="text-sm">Inscrições abertas</p>
              <p class="text-xs text-muted-foreground">Desligada, a página avisa que as inscrições estão fechadas.</p>
            </div>
            <PainelInterruptor v-model="f.ativo" rotulo="Inscrições abertas" sem-rotulo />
          </div>
        </section>

        <section class="space-y-4 border-t border-border pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          <PainelSecaoTitulo icone="fa-palette" titulo="Aparência" texto="Cor da página de inscrição e do ingresso." />
          <PainelFormulariosSeletorCor v-model="f.cor" rotulo="Cor principal" />
          <div class="flex items-center justify-between gap-4">
            <span class="text-sm text-muted-foreground">Degradê com uma 2ª cor</span>
            <PainelInterruptor
              :model-value="!!f.cor2"
              rotulo="Degradê com uma 2ª cor"
              sem-rotulo
              @update:model-value="usarDegrade"
            />
          </div>
          <PainelFormulariosSeletorCor v-if="f.cor2" v-model="f.cor2" rotulo="2ª cor" />
          <div
            class="h-11 rounded-xl"
            :style="{ backgroundImage: `linear-gradient(120deg, ${f.cor}, ${f.cor2 || f.cor})` }"
            aria-hidden="true"
          />
          <AppInput
            v-model="f.whatsapp"
            label="WhatsApp para dúvidas (opcional)"
            placeholder="(11) 91234-5678"
            inputmode="tel"
            :formatar="formatarTelefone"
            :maxlength="16"
            :erro="erros.whatsapp"
          />
          <p class="-mt-2 text-xs text-muted-foreground">Aparece como “Falar com a equipe” na página e no ingresso.</p>
        </section>
      </div>
    </form>

    <template #rodape>
      <p v-if="erroGeral" role="alert" class="mr-auto self-center text-sm text-red-600 dark:text-red-300">{{ erroGeral }}</p>
      <AppButton variant="ghost" :disabled="salvando" @click="aberto = false">Cancelar</AppButton>
      <AppButton type="submit" form="form-palestra" :loading="salvando">
        {{ palestra ? 'Salvar alterações' : 'Criar palestra' }}
      </AppButton>
    </template>
  </AppModal>
</template>
