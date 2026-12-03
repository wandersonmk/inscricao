<script setup lang="ts">
// Cadastro e edição de curso (<PainelCursoModal />), em abas:
// Curso (nome, frase, grade em PDF e onde aparece) · Pagamento (valor,
// parcelas, juros, Pix direto e link reserva) · Turma. Matrícula aberta exige
// só o valor: o site cobra pelo Asaas. Ao salvar com erro, abre a aba onde
// está o problema.
import { VALOR_MINIMO_ASAAS } from '#shared/utils/cartao'

const aberto = defineModel<boolean>({ default: false })

/** professores: nomes já usados nos cursos (opções do campo Professor). */
const props = defineProps<{ curso: Curso | null, professores?: string[] }>()
const emit = defineEmits<{ salvo: [curso: Curso] }>()

const supabase = useSupabase()

type CampoErro = 'nome' | 'valor' | 'link' | 'ordem' | 'subtitulo' | 'carga' | 'encontros' | 'inicio' | 'vagas'
  | 'agenda' | 'horario' | 'nivel' | 'professor' | 'parcelas' | 'parcelasMax' | 'chavePix' | 'pixTitular' | 'whatsappComprovante'

type Aba = 'curso' | 'pagamento' | 'turma'
const ABAS: { valor: Aba, titulo: string, icone: string, campos: CampoErro[] }[] = [
  { valor: 'curso', titulo: 'Curso', icone: 'fa-book-open', campos: ['nome', 'subtitulo', 'ordem'] },
  { valor: 'pagamento', titulo: 'Pagamento', icone: 'fa-wallet', campos: ['valor', 'parcelasMax', 'parcelas', 'link', 'chavePix', 'pixTitular', 'whatsappComprovante'] },
  { valor: 'turma', titulo: 'Turma', icone: 'fa-calendar-days', campos: ['vagas', 'carga', 'encontros', 'inicio', 'agenda', 'horario', 'nivel', 'professor'] }
]
const aba = ref<Aba>('curso')
const idAbas = useId()
const abaTemErro = (a: (typeof ABAS)[number]) => a.campos.some(c => erros.value[c])

/** Setas esquerda/direita trocam de aba (padrão de abas acessíveis). */
function teclarAba(evento: KeyboardEvent) {
  if (evento.key !== 'ArrowRight' && evento.key !== 'ArrowLeft') return
  evento.preventDefault()
  const i = ABAS.findIndex(a => a.valor === aba.value)
  const proxima = ABAS[(i + (evento.key === 'ArrowRight' ? 1 : ABAS.length - 1)) % ABAS.length]!
  aba.value = proxima.valor
  nextTick(() => document.getElementById(`${idAbas}-aba-${proxima.valor}`)?.focus())
}

/** Quem paga a taxa do cartão nas parcelas. */
type ModoJuros = 'escola' | 'aluno' | 'misto'
const MODOS: { valor: ModoJuros, titulo: string, texto: string }[] = [
  { valor: 'escola', titulo: 'Por nossa conta', texto: 'Todas as parcelas sem juros para o aluno.' },
  { valor: 'aluno', titulo: 'Do aluno', texto: 'À vista sem juros; parcelado, o aluno paga a taxa.' },
  { valor: 'misto', titulo: 'Misto', texto: 'Sem juros até um número; acima dele, o aluno paga.' }
]

const campoNome = ref('')
const campoValor = ref('')
const campoLink = ref('')
const campoPre = ref(true)
const campoMatricula = ref(false)
const campoOrdem = ref('0')
const campoSubtitulo = ref('')
const campoCarga = ref('')
const campoEncontros = ref('')
/** Vagas da turma (vazio = sem limite). Ocupadas = pagamentos confirmados. */
const campoVagas = ref('')
const ocupadas = ref<number | null>(null)
const campoInicio = ref('')
const campoAgenda = ref('')
const campoHorario = ref('')
const campoNivel = ref('')
const campoProfessor = ref('')
/** "Sem juros até" (só no modo misto). */
const campoParcelas = ref('')
const campoParcelasMax = ref('')
const campoJuros = ref<ModoJuros>('escola')
const campoChavePix = ref('')
const campoPixTitular = ref('')
const campoWhatsappComprovante = ref('')
/** Link do PDF da grade (sobe na hora; vai para o curso ao salvar). */
const campoGrade = ref<string | null>(null)
const enviandoGrade = ref(false)
/** Curso novo: o id já nasce aqui, para o PDF da grade ir para a pasta dele. */
const idNovo = ref('')
const grade = ref<{ confirmar: () => void } | null>(null)
const erros = ref<Partial<Record<CampoErro, string>>>({})
const erroGeral = ref('')
const salvando = ref(false)

// Nível: lista fixa (um valor antigo diferente continua na lista).
const NIVEIS = ['Iniciante', 'Intermediário', 'Avançado', 'Todos os níveis']
const opcoesNivel = computed(() => {
  const lista = [...NIVEIS]
  const atual = campoNivel.value.trim()
  if (atual && !lista.includes(atual)) lista.push(atual)
  return lista.map(n => ({ valor: n, rotulo: n }))
})

// Professor: nomes já usados nos cursos + "Novo professor" (abre um campo).
const NOVO_PROFESSOR = '__novo__'
const professorNovo = ref(false)
const campoNomeProfessor = ref<HTMLElement | null>(null)
const opcoesProfessor = computed(() => {
  const nomes = new Set((props.professores ?? []).map(n => n.trim()).filter(Boolean))
  const atual = campoProfessor.value.trim()
  if (atual && !professorNovo.value) nomes.add(atual)
  return [
    ...[...nomes].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(n => ({ valor: n, rotulo: n })),
    { valor: NOVO_PROFESSOR, rotulo: '+ Novo professor' }
  ]
})
const escolhaProfessor = computed({
  get: () => (professorNovo.value ? NOVO_PROFESSOR : campoProfessor.value),
  set: (valor: string) => {
    if (valor === NOVO_PROFESSOR) {
      professorNovo.value = true
      campoProfessor.value = ''
      nextTick(() => campoNomeProfessor.value?.querySelector('input')?.focus())
    }
    else {
      professorNovo.value = false
      campoProfessor.value = valor
    }
  }
})

// Abriu: carrega o curso escolhido (ou limpa, para um curso novo).
watch(aberto, (agora) => {
  if (!agora) return
  const c = props.curso
  aba.value = 'curso'
  professorNovo.value = false
  campoNome.value = c?.nome ?? ''
  campoValor.value = valorParaCampo(c?.valor)
  campoLink.value = c?.link_pagamento ?? ''
  campoPre.value = c?.mostrar_na_pre_matricula ?? true
  campoMatricula.value = c?.matricula_aberta ?? false
  campoOrdem.value = String(c?.ordem ?? 0)
  campoSubtitulo.value = c?.subtitulo ?? ''
  campoCarga.value = c?.carga_horas ? String(c.carga_horas) : ''
  campoEncontros.value = c?.encontros ? String(c.encontros) : ''
  campoVagas.value = c?.vagas ? String(c.vagas) : ''
  ocupadas.value = null
  if (c?.id) void carregarOcupadas(c.id)
  campoInicio.value = c?.inicio ? formatarDia(c.inicio) : ''
  campoAgenda.value = c?.agenda ?? ''
  campoHorario.value = c?.horario ?? ''
  campoNivel.value = c?.nivel ?? ''
  campoProfessor.value = c?.professor ?? ''
  // parcelas = sem juros até; parcelas_max = máximo (vazio = igual a parcelas).
  const semJuros = c?.parcelas ?? null
  const maximo = Math.max(semJuros ?? 0, c?.parcelas_max ?? 0)
  campoParcelasMax.value = maximo ? String(maximo) : ''
  campoJuros.value = !maximo || maximo <= (semJuros ?? 1) ? 'escola' : (semJuros ?? 1) <= 1 ? 'aluno' : 'misto'
  campoParcelas.value = campoJuros.value === 'misto' && semJuros ? String(semJuros) : ''
  campoChavePix.value = c?.chave_pix ?? ''
  campoPixTitular.value = c?.pix_titular ?? ''
  campoWhatsappComprovante.value = formatarTelefone(c?.whatsapp_comprovante)
  campoGrade.value = c?.grade_url ?? null
  enviandoGrade.value = false
  idNovo.value = c ? '' : crypto.randomUUID()
  erros.value = {}
  erroGeral.value = ''
  versaoFrase++
  gerandoFrase.value = false
  erroFrase.value = ''
  fraseSemClaude.value = false
})

// Frase abaixo do nome gerada pela IA (Claude) a partir do nome do curso.
const { enviar } = useApiPainel()
const gerandoFrase = ref(false)
const erroFrase = ref('')
const fraseSemClaude = ref(false)
/** Reabrir o cadastro descarta uma frase que ainda estava a caminho. */
let versaoFrase = 0
const podeGerarFrase = computed(() => campoNome.value.trim().length >= 2)

async function gerarFrase() {
  const nome = campoNome.value.trim()
  if (nome.length < 2 || gerandoFrase.value) return
  const versao = ++versaoFrase
  gerandoFrase.value = true
  erroFrase.value = ''
  fraseSemClaude.value = false
  const detalhes = [
    campoNivel.value.trim() && `Nível: ${campoNivel.value.trim()}`,
    campoCarga.value.trim() && `${campoCarga.value.trim()} horas`,
    campoEncontros.value.trim() && `${campoEncontros.value.trim()} encontros`,
    campoSubtitulo.value.trim() && `Frase atual: ${campoSubtitulo.value.trim()}`
  ].filter(Boolean).join('; ')
  try {
    const r = await enviar<{ frase: string }>('/api/ia/frase-curso', { nome, detalhes })
    if (versao !== versaoFrase) return
    campoSubtitulo.value = r.frase
    if (erros.value.subtitulo) erros.value = { ...erros.value, subtitulo: undefined }
  }
  catch (erro) {
    if (versao !== versaoFrase) return
    fraseSemClaude.value = (erro as { statusCode?: number })?.statusCode === 412
    erroFrase.value = mensagemDoErro(erro, 'Não foi possível gerar a frase agora. Tente de novo.')
  }
  finally {
    if (versao === versaoFrase) gerandoFrase.value = false
  }
}

/** Número inteiro opcional entre min e max. undefined = inválido. */
function lerInteiro(texto: string, min: number, max: number): number | null | undefined {
  const t = texto.trim()
  if (!t) return null
  if (!/^\d+$/.test(t)) return undefined
  const n = Number(t)
  return n >= min && n <= max ? n : undefined
}

/** "18/01/2027" -> "2027-01-18". Vazio -> null; data impossível -> undefined. */
function lerData(texto: string): string | null | undefined {
  const t = texto.trim()
  if (!t) return null
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t)
  if (!m) return undefined
  const iso = `${m[3]}-${m[2]}-${m[1]}`
  const data = new Date(`${iso}T00:00:00Z`)
  return !Number.isNaN(data.getTime()) && data.toISOString().startsWith(iso) ? iso : undefined
}

/** Texto opcional: vazio vira null; fora do tamanho, erro. */
function lerTexto(texto: string, max: number, min = 2): string | null | undefined {
  const t = texto.trim()
  if (!t) return null
  return t.length >= min && t.length <= max ? t : undefined
}

function validar() {
  const e: typeof erros.value = {}
  const nome = campoNome.value.trim()
  if (nome.length < 2 || nome.length > 120) e.nome = 'Use de 2 a 120 caracteres.'
  const valor = lerValorEmReais(campoValor.value)
  if (campoValor.value.trim() && (valor === null || valor <= 0)) e.valor = 'Informe um valor maior que zero.'
  else if (valor !== null && valor < VALOR_MINIMO_ASAAS) e.valor = 'O mínimo é R$ 5,00: abaixo disso o Asaas não gera Pix nem cartão.'
  else if (campoMatricula.value && valor === null) e.valor = 'Para abrir a matrícula, informe o valor.'
  const link = campoLink.value.trim()
  // Opcional: o site cobra pelo Asaas; o link só aparece se o Asaas falhar.
  if (link && !/^https:\/\/\S+$/i.test(link)) e.link = 'O link precisa começar com https://'
  if (!/^-?\d+$/.test(campoOrdem.value.trim())) e.ordem = 'Use um número inteiro.'

  const subtitulo = lerTexto(campoSubtitulo.value, 160)
  if (subtitulo === undefined) e.subtitulo = 'Use de 2 a 160 caracteres.'
  const carga = lerInteiro(campoCarga.value, 1, 1000)
  if (carga === undefined) e.carga = 'Número de horas (ex.: 30).'
  const vagas = lerInteiro(campoVagas.value, 1, 10000)
  if (vagas === undefined) e.vagas = 'Número de vagas (ex.: 20) ou vazio para sem limite.'
  const encontros = lerInteiro(campoEncontros.value, 1, 200)
  if (encontros === undefined) e.encontros = 'Número de encontros (ex.: 10).'
  const inicio = lerData(campoInicio.value)
  if (inicio === undefined) e.inicio = 'Use DD/MM/AAAA (ex.: 18/01/2027).'
  const agenda = lerTexto(campoAgenda.value, 120)
  if (agenda === undefined) e.agenda = 'Use de 2 a 120 caracteres.'
  const horario = lerTexto(campoHorario.value, 60)
  if (horario === undefined) e.horario = 'Use de 2 a 60 caracteres.'
  const nivel = lerTexto(campoNivel.value, 40)
  if (nivel === undefined) e.nivel = 'Use de 2 a 40 caracteres.'
  const professor = lerTexto(campoProfessor.value, 80)
  if (professor === undefined) e.professor = 'Use de 2 a 80 caracteres.'
  // Cartão: parcelas = sem juros até; parcelas_max = máximo.
  const maximo = lerInteiro(campoParcelasMax.value, 1, MAX_PARCELAS_CARTAO)
  let parcelas: number | null = null
  let parcelasMax: number | null = null
  if (maximo === undefined) e.parcelasMax = `De 1 a ${MAX_PARCELAS_CARTAO} (limite do Asaas).`
  else if (maximo) {
    parcelasMax = maximo
    if (maximo === 1 || campoJuros.value === 'escola') parcelas = maximo
    else if (campoJuros.value === 'aluno') parcelas = 1
    else if (maximo < 3) e.parcelas = 'Para misturar, o máximo precisa ser 3 ou mais.'
    else {
      const ate = lerInteiro(campoParcelas.value, 2, maximo - 1)
      if (!ate) e.parcelas = `De 2 a ${maximo - 1} (menor que o máximo de ${maximo}x).`
      else parcelas = ate
    }
  }

  const chavePix = lerTexto(campoChavePix.value, 140, 1)
  if (chavePix === undefined) e.chavePix = 'Use até 140 caracteres.'
  const pixTitular = lerTexto(campoPixTitular.value, 120)
  if (pixTitular === undefined) e.pixTitular = 'Use de 2 a 120 caracteres.'
  const whatsappComprovante = campoWhatsappComprovante.value.replace(/\D/g, '')
  if (whatsappComprovante && (whatsappComprovante.length < 10 || whatsappComprovante.length > 11)) {
    e.whatsappComprovante = 'DDD + número (ex.: (11) 91234-5678).'
  }
  else if (chavePix && !whatsappComprovante) {
    e.whatsappComprovante = 'Informe o WhatsApp que recebe o comprovante.'
  }

  erros.value = e
  return {
    ok: !Object.keys(e).length,
    dados: {
      nome,
      valor,
      link_pagamento: link || null,
      subtitulo: subtitulo ?? null,
      carga_horas: carga ?? null,
      encontros: encontros ?? null,
      vagas: vagas ?? null,
      inicio: inicio ?? null,
      agenda: agenda ?? null,
      horario: horario ?? null,
      nivel: nivel ?? null,
      professor: professor ?? null,
      parcelas,
      parcelas_max: parcelasMax,
      chave_pix: chavePix ?? null,
      pix_titular: pixTitular ?? null,
      whatsapp_comprovante: whatsappComprovante || null,
      grade_url: campoGrade.value
    }
  }
}

/** Quantas vagas já foram ocupadas (pagamento confirmado) nesta turma. */
async function carregarOcupadas(id: string) {
  const { data } = await supabase.rpc('academy_cursos_vagas')
  const linha = (data as { id: string, ocupadas: number }[] | null)?.find(v => v.id === id)
  if (props.curso?.id === id) ocupadas.value = linha?.ocupadas ?? 0
}

/** Texto de apoio do campo de vagas. */
const resumoVagas = computed(() => {
  const total = lerInteiro(campoVagas.value, 1, 10000)
  if (ocupadas.value === null) return total ? 'Cada pagamento confirmado ocupa uma vaga.' : 'Vazio: sem limite (o site não mostra vagas).'
  if (!total) return `${ocupadas.value} com pagamento confirmado. Vazio: sem limite.`
  const restam = Math.max(total - ocupadas.value, 0)
  return restam ? `${ocupadas.value} ocupadas · restam ${restam}.` : `Turma lotada (${ocupadas.value} ocupadas): a matrícula fecha no site.`
})

/** Máximo de parcelas digitado (0 = vazio ou inválido). */
const maximoAtual = computed(() => lerInteiro(campoParcelasMax.value, 1, MAX_PARCELAS_CARTAO) ?? 0)

/** No misto, o "sem juros até" precisa ficar abaixo do máximo de parcelas. */
const avisoMisto = computed(() => {
  if (campoJuros.value !== 'misto') return ''
  const max = maximoAtual.value
  const ate = lerInteiro(campoParcelas.value, 1, 99)
  if (max > 1 && max < 3) return `Com máximo de ${max}x não dá para misturar. Aumente o máximo de parcelas (ao lado do valor), por exemplo para 12.`
  if (ate && ate >= max) return `O máximo de parcelas está em ${max}x, então não sobra parcela com juros. Para o aluno poder parcelar acima de ${ate}x pagando a taxa, aumente o máximo de parcelas (ao lado do valor), por exemplo para 12. O Asaas aceita até 21x.`
  return ''
})

/** Como o parcelamento vai aparecer para o aluno, com o valor digitado. */
const previa = computed(() => {
  const valor = lerValorEmReais(campoValor.value)
  const max = maximoAtual.value
  if (!valor || max < 2) return ''
  const semJuros = campoJuros.value === 'escola'
    ? max
    : campoJuros.value === 'aluno' ? 1 : lerInteiro(campoParcelas.value, 2, max - 1)
  if (!semJuros) return ''
  const plano = planoCartao(Math.round(valor * 100), semJuros, max)
  const partes: string[] = []
  const ultimaSem = [...plano].reverse().find(o => !o.juros && o.parcelas > 1)
  if (ultimaSem) partes.push(`até ${ultimaSem.parcelas}x de ${formatarMoeda(ultimaSem.total / ultimaSem.parcelas)} sem juros`)
  const ultima = plano[plano.length - 1]
  if (ultima?.juros) partes.push(`${ultima.parcelas}x de ${formatarMoeda(ultima.total / ultima.parcelas)} com juros (total ${formatarMoeda(ultima.total)})`)
  if (plano.length < max) partes.push(`limitado a ${plano.length}x pela parcela mínima de R$ 5,00`)
  return partes.join(' · ')
})

async function salvar() {
  if (enviandoGrade.value) {
    erroGeral.value = 'Espere o PDF da grade terminar de enviar para salvar.'
    return
  }
  const { ok, dados } = validar()
  if (!ok) {
    // Leva para a aba do problema (a atual, se o erro estiver nela).
    const atual = ABAS.find(a => a.valor === aba.value)
    if (!atual || !abaTemErro(atual)) aba.value = ABAS.find(abaTemErro)?.valor ?? aba.value
    return
  }
  salvando.value = true
  erroGeral.value = ''
  const linha = {
    ...dados,
    mostrar_na_pre_matricula: campoPre.value,
    matricula_aberta: campoMatricula.value,
    ordem: Number(campoOrdem.value.trim())
  }
  const consulta = props.curso
    ? supabase.from('academy_cursos').update(linha).eq('id', props.curso.id)
    : supabase.from('academy_cursos').insert({ ...linha, id: idNovo.value })
  const { data, error } = await consulta.select('*').single()
  salvando.value = false
  if (error) {
    erroGeral.value = 'Não foi possível salvar o curso. Tente de novo.'
    return
  }
  // Salvo: o PDF antigo da grade (trocado ou removido) sai do armazenamento.
  grade.value?.confirmar()
  emit('salvo', data as Curso)
  aberto.value = false
}
</script>

<template>
  <AppModal v-model="aberto" :titulo="props.curso ? 'Editar curso' : 'Novo curso'" largura="2xl" :travado="salvando">
    <template #abas>
      <div role="tablist" aria-label="Partes do cadastro do curso" class="-mb-px flex gap-1 overflow-x-auto" @keydown="teclarAba">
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
          <span v-if="abaTemErro(a)" class="h-1.5 w-1.5 rounded-full bg-red-500" aria-hidden="true" />
          <span v-if="abaTemErro(a)" class="sr-only">(tem campo para corrigir)</span>
        </button>
      </div>
    </template>

    <form id="form-curso" novalidate class="min-h-[min(30rem,calc(100dvh-16rem))]" @submit.prevent="salvar">
      <!-- Aba Curso: nome, frase e onde aparece -->
      <div
        v-show="aba === 'curso'"
        :id="`${idAbas}-painel-curso`"
        role="tabpanel"
        :aria-labelledby="`${idAbas}-aba-curso`"
        class="grid gap-6 lg:grid-cols-2 lg:gap-8"
      >
        <section class="space-y-3.5">
          <PainelSecaoTitulo icone="fa-book-open" titulo="Curso" texto="Nome, frase e grade que aparecem no site." />
          <AppInput v-model="campoNome" label="Nome do curso" :erro="erros.nome" />
          <div class="relative">
            <AppInput v-model="campoSubtitulo" label="Frase abaixo do nome (opcional)" placeholder="Aplicativos profissionais com Inteligência Artificial" :erro="erros.subtitulo" />
            <!-- Gera a frase com IA a partir do nome (fica na linha do rótulo, à direita). -->
            <button
              type="button"
              class="absolute right-0 top-0 inline-flex h-5 items-center gap-1.5 rounded-md px-1.5 text-xs text-violet-700 transition-colors hover:bg-violet-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/50 disabled:cursor-not-allowed disabled:opacity-50 dark:text-violet-300"
              :disabled="gerandoFrase || !podeGerarFrase"
              :title="podeGerarFrase ? 'Gerar uma frase com IA a partir do nome do curso' : 'Escreva o nome do curso primeiro'"
              :aria-busy="gerandoFrase || undefined"
              @click="gerarFrase"
            >
              <i class="fa-solid text-[11px]" :class="gerandoFrase ? 'fa-spinner fa-spin' : 'fa-wand-magic-sparkles'" aria-hidden="true" />
              {{ gerandoFrase ? 'Gerando…' : 'Gerar com IA' }}
            </button>
          </div>
          <p v-if="erroFrase" role="alert" class="-mt-2 text-xs text-red-600 dark:text-red-300">
            {{ erroFrase }}
            <NuxtLink v-if="fraseSemClaude" to="/painel/configuracoes" class="ml-1 underline underline-offset-2">Abrir Configurações</NuxtLink>
          </p>
          <!-- Grade do curso: o site mostra o botão de baixar na matrícula. -->
          <PainelCursosGrade
            ref="grade"
            v-model="campoGrade"
            v-model:enviando="enviandoGrade"
            :curso-id="props.curso?.id ?? idNovo"
            :nome-curso="campoNome"
            :original="props.curso?.grade_url ?? null"
          />
        </section>

        <section class="space-y-3.5 border-t border-border pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          <PainelSecaoTitulo icone="fa-eye" titulo="Onde aparece" texto="Em quais links o curso entra e em que ordem." />
          <div class="space-y-3 rounded-xl border border-border p-3.5">
            <label class="flex cursor-pointer items-start gap-3 text-sm">
              <input v-model="campoMatricula" type="checkbox" class="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-violet-500">
              <span>
                Matrícula aberta
                <span class="block text-xs text-muted-foreground">Aparece no site com o valor e o pagamento (Pix e cartão). Precisa do valor, na aba Pagamento.</span>
              </span>
            </label>
            <label class="flex cursor-pointer items-start gap-3 text-sm">
              <input v-model="campoPre" type="checkbox" class="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-violet-500">
              <span>
                Aparece na pré-matrícula
                <span class="block text-xs text-muted-foreground">Na lista de cursos de interesse (sem pagamento).</span>
              </span>
            </label>
          </div>
          <AppInput v-model="campoOrdem" label="Ordem na lista (menor primeiro)" inputmode="numeric" class="sm:max-w-[14rem]" :erro="erros.ordem" />
        </section>
      </div>

      <!-- Aba Pagamento: valor e parcelas à esquerda; Pix direto e link reserva à direita -->
      <div
        v-show="aba === 'pagamento'"
        :id="`${idAbas}-painel-pagamento`"
        role="tabpanel"
        :aria-labelledby="`${idAbas}-aba-pagamento`"
        class="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-8"
      >
        <section class="space-y-3.5">
          <PainelSecaoTitulo icone="fa-wallet" titulo="Valor e parcelas" texto="Pix e cartão pelo Asaas, direto no site." />
          <div class="grid gap-3.5 sm:grid-cols-2">
              <AppInput
                v-model="campoValor"
                label="Valor"
                inputmode="numeric"
                placeholder="R$ 0,00"
                :formatar="formatarReais"
                :erro="erros.valor"
              />
              <AppInput v-model="campoParcelasMax" label="Máximo de parcelas no cartão" inputmode="numeric" placeholder="12" :erro="erros.parcelasMax" />
            </div>

            <!-- Quem paga os juros do parcelamento -->
            <div v-if="maximoAtual > 1" class="space-y-3 rounded-xl border border-border bg-muted/40 p-3.5">
              <div class="flex items-start gap-2.5">
                <i class="fa-regular fa-credit-card mt-0.5 text-violet-600 dark:text-violet-300" aria-hidden="true" />
                <div>
                  <p id="titulo-juros" class="text-sm">Juros do parcelamento</p>
                  <p class="text-xs text-muted-foreground">Quem paga a taxa do cartão nas parcelas.</p>
                </div>
              </div>
              <div class="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-labelledby="titulo-juros">
                <label
                  v-for="m in MODOS"
                  :key="m.valor"
                  class="flex cursor-pointer flex-col gap-1 rounded-lg border p-2.5 text-sm transition-colors"
                  :class="campoJuros === m.valor ? 'border-violet-500 bg-violet-500/10' : 'border-border bg-card hover:border-violet-400/60'"
                >
                  <span class="flex items-center gap-2">
                    <input v-model="campoJuros" type="radio" name="juros" :value="m.valor" class="h-3.5 w-3.5 shrink-0 cursor-pointer accent-violet-500">
                    {{ m.titulo }}
                  </span>
                  <span class="text-xs leading-snug text-muted-foreground">{{ m.texto }}</span>
                </label>
              </div>
              <AppInput
                v-if="campoJuros === 'misto'"
                v-model="campoParcelas"
                label="Sem juros até (vezes)"
                inputmode="numeric"
                placeholder="3"
                class="sm:max-w-[14rem]"
                :erro="erros.parcelas"
              />
              <p v-if="avisoMisto" class="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-800 ring-1 ring-inset ring-amber-500/30 dark:text-amber-200">
                {{ avisoMisto }}
              </p>
              <p v-if="previa" class="rounded-lg bg-card px-3 py-2 text-xs ring-1 ring-inset ring-border">
                <span class="text-muted-foreground">No site:</span> {{ previa }}
              </p>
              <p class="text-xs leading-relaxed text-muted-foreground">
                O cartão cai em até 2 dias úteis (antecipação automática do Asaas). Nas parcelas com juros, o aluno paga as taxas do cartão (3,49% até 6x, 3,99% até 12x, 4,29% até 21x, mais R$ 0,49) e da antecipação (1,60% ao mês por parcela), e a escola recebe o valor cheio do curso. Nas sem juros, as taxas são da escola.
              </p>
            </div>
            <p v-else class="rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground ring-1 ring-inset ring-border">
              Sem máximo de parcelas, o cartão aceita só à vista. Coloque 2 ou mais para parcelar (o Asaas aceita até 21x).
            </p>
        </section>

        <section class="space-y-3.5 border-t border-border pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          <PainelSecaoTitulo icone="fa-life-ring" titulo="Reserva" texto="Opcional: só aparece se o Asaas estiver fora do ar." />
            <div class="space-y-3 rounded-xl border border-border bg-muted/40 p-3.5">
              <div class="flex items-start gap-2.5">
                <i class="fa-brands fa-pix mt-0.5 text-teal-600 dark:text-teal-300" aria-hidden="true" />
                <div>
                  <p class="text-sm">Pix direto <span class="text-xs text-muted-foreground">(opcional)</span></p>
                  <p class="text-xs text-muted-foreground">A pessoa copia a chave e aparece o botão para mandar o comprovante pelo WhatsApp.</p>
                </div>
              </div>
              <div class="grid gap-3.5 sm:grid-cols-2">
                <AppInput
                  v-model="campoChavePix"
                  label="Chave Pix"
                  placeholder="CNPJ, e-mail, telefone..."
                  :maxlength="140"
                  :erro="erros.chavePix"
                />
                <AppInput
                  v-model="campoPixTitular"
                  label="Titular da chave"
                  placeholder="Agzap Systems"
                  :erro="erros.pixTitular"
                />
                <AppInput
                  v-model="campoWhatsappComprovante"
                  label="WhatsApp do comprovante"
                  type="tel"
                  inputmode="tel"
                  placeholder="(11) 91234-5678"
                  :formatar="formatarTelefone"
                  :erro="erros.whatsappComprovante"
                  class="sm:col-span-2"
                />
              </div>
            </div>

            <AppInput
              v-model="campoLink"
              label="Link de pagamento reserva (InfinitePay, opcional)"
              type="url"
              inputmode="url"
              placeholder="https://"
              :erro="erros.link"
            />
            <p class="-mt-2 text-xs text-muted-foreground">Botão "Pagar via Pix ou cartão" que abre a InfinitePay.</p>
        </section>
      </div>

      <!-- Aba Turma -->
      <div
        v-show="aba === 'turma'"
        :id="`${idAbas}-painel-turma`"
        role="tabpanel"
        :aria-labelledby="`${idAbas}-aba-turma`"
      >
        <section class="space-y-3.5">
          <PainelSecaoTitulo icone="fa-calendar-days" titulo="Turma" texto="Opcional: o site mostra só o que estiver preenchido." />
          <div class="grid gap-3.5 lg:grid-cols-4">
            <div>
              <AppInput v-model="campoVagas" label="Vagas da turma" inputmode="numeric" placeholder="Sem limite" :erro="erros.vagas" />
              <p v-if="!erros.vagas" class="mt-1.5 text-xs text-muted-foreground" aria-live="polite">{{ resumoVagas }}</p>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            <AppInput v-model="campoCarga" label="Horas" inputmode="numeric" placeholder="30" :erro="erros.carga" />
            <AppInput v-model="campoEncontros" label="Encontros" inputmode="numeric" placeholder="10" :erro="erros.encontros" />
            <PainelDataPicker v-model="campoInicio" label="Início" :erro="erros.inicio" />
            <AppInput v-model="campoHorario" label="Horário" placeholder="18h às 21h" :erro="erros.horario" />
          </div>
          <div class="grid gap-3.5 lg:grid-cols-4">
            <AppInput v-model="campoAgenda" label="Dias das aulas" placeholder="Segundas, quartas e sextas" :erro="erros.agenda" class="lg:col-span-2" />
            <AppSelect v-model="campoNivel" label="Nível" :opcoes="opcoesNivel" placeholder="Não informar" permitir-vazio :erro="erros.nivel" />
            <div class="space-y-2">
              <AppSelect v-model="escolhaProfessor" label="Professor" :opcoes="opcoesProfessor" placeholder="Não informar" permitir-vazio :erro="professorNovo ? undefined : erros.professor" />
              <div v-if="professorNovo" ref="campoNomeProfessor">
                <AppInput v-model="campoProfessor" label="Nome do novo professor" placeholder="Nome e sobrenome" :maxlength="120" :erro="erros.professor" />
              </div>
            </div>
          </div>
        </section>
      </div>

      <p v-if="erroGeral" role="alert" class="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-red-600 dark:text-red-300">
        {{ erroGeral }}
      </p>
    </form>

    <template #rodape>
      <AppButton variant="ghost" :disabled="salvando" @click="aberto = false">Cancelar</AppButton>
      <AppButton type="submit" form="form-curso" :loading="salvando" :disabled="enviandoGrade" :title="enviandoGrade ? 'Espere o PDF da grade terminar de enviar' : undefined">Salvar curso</AppButton>
    </template>
  </AppModal>
</template>
