<script setup lang="ts">
// Inscrição em etapas (<InscricaoAssistente tipo cursos />): uma pergunta por
// tela, Enter avança, barra de progresso e revisão antes de enviar.
// Matrícula: curso → nome → WhatsApp → CPF → endereço → revisão.
// Pré-matrícula: curso (ou "Outro curso") → nome → WhatsApp → revisão.
// Compacto (padrão de checkout) e fácil para qualquer pessoa, inclusive idosos:
// campos de 16px, contraste alto, "Passo 2 de 6 — Seu nome" por extenso,
// botão Voltar com texto e erros em palavras simples, com ícone, sob o campo.
import { APP } from '~/constants/app'
import { tomDaTurma } from '~/constants/turmas'

type Etapa = 'curso' | 'nome' | 'whatsapp' | 'cpf' | 'endereco' | 'revisao'

const props = defineProps<{
  tipo: TipoInscricao
  /** Só os cursos deste tipo (abertos para matrícula ou para pré-matrícula). */
  cursos: CursoPublico[]
  /** Curso vindo do link (?curso=...): já marcado e a inscrição começa no nome. */
  cursoInicial?: string | null
}>()

const emit = defineEmits<{
  enviado: [resultado: ResultadoEnvio]
  cursoIndisponivel: []
  /** Curso marcado agora (para o resumo ao lado do formulário). */
  curso: [curso: CursoPublico | null]
}>()

const matricula = props.tipo === 'matricula'
const ETAPAS: Etapa[] = matricula
  ? ['curso', 'nome', 'whatsapp', 'cpf', 'endereco', 'revisao']
  : ['curso', 'nome', 'whatsapp', 'revisao']
const CAMPOS: Record<Etapa, CampoInscricao[]> = {
  curso: ['cursoId', 'cursoSugerido'],
  nome: ['nome'],
  whatsapp: ['whatsapp', 'email'],
  cpf: ['cpf'],
  endereco: ['cep', 'rua', 'numero', 'complemento', 'bairro', 'cidade', 'uf'],
  revisao: []
}

// Curso marcado de início: o do link ou, na matrícula, o único aberto.
const doLink = props.cursoInicial && props.cursos.some(c => c.id === props.cursoInicial) ? props.cursoInicial : ''
const unico = matricula && props.cursos.length === 1 ? props.cursos[0]!.id : ''

const { form, erros, erroGeral, enviando, resultado, enviar, guardarInicio } = useInscricao(props.tipo, {
  aoCursoIndisponivel: () => emit('cursoIndisponivel'),
  cursoInicial: doLink || unico
})
watch(resultado, (r) => {
  if (r) emit('enviado', r)
})

// ---- Navegação --------------------------------------------------------------
const indice = ref(doLink ? 1 : 0)
const etapa = computed(() => ETAPAS[indice.value]!)
const direcao = ref<'frente' | 'tras'>('frente')
const voltarParaRevisao = ref(false)
const tremer = ref(false)
const caixa = ref<HTMLElement | null>(null)

function errosDaEtapa(e: Etapa): ErrosInscricao {
  const todos = validarInscricao(form, props.tipo)
  const so: ErrosInscricao = {}
  for (const campo of CAMPOS[e]) if (todos[campo]) so[campo] = todos[campo]
  return so
}

function sacudir() {
  tremer.value = false
  requestAnimationFrame(() => {
    tremer.value = true
    setTimeout(() => (tremer.value = false), 450)
  })
}

async function focarCampo() {
  await nextTick()
  const alvo = caixa.value?.querySelector<HTMLElement>('[aria-invalid="true"]')
    ?? caixa.value?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')
    ?? caixa.value?.querySelector<HTMLElement>('input:not([type="hidden"]), [role="radio"]')
  alvo?.focus({ preventScroll: true })
}

function irPara(novo: number) {
  direcao.value = novo > indice.value ? 'frente' : 'tras'
  indice.value = novo
}

async function avancar() {
  if (etapa.value === 'revisao') {
    await enviar()
    // Algum campo foi recusado (aqui ou no servidor): volta para a etapa dele.
    const primeiro = ETAPAS.findIndex(e => CAMPOS[e].some(c => erros.value[c]))
    if (primeiro >= 0) {
      voltarParaRevisao.value = true
      irPara(primeiro)
      sacudir()
    }
    return
  }

  const encontrados = errosDaEtapa(etapa.value)
  if (temErros(encontrados)) {
    erros.value = { ...erros.value, ...encontrados }
    if (etapa.value === 'endereco' && (encontrados.rua || encontrados.bairro || encontrados.cidade || encontrados.uf)) {
      editarEndereco.value = true
    }
    sacudir()
    focarCampo()
    return
  }

  // Com nome e WhatsApp certos, guarda o contato de quem começou.
  guardarInicio(etapa.value)

  if (voltarParaRevisao.value) {
    voltarParaRevisao.value = false
    irPara(ETAPAS.length - 1)
  } else {
    irPara(indice.value + 1)
  }
}

function voltar() {
  voltarParaRevisao.value = false
  if (indice.value > 0) irPara(indice.value - 1)
}

function alterar(e: Etapa) {
  voltarParaRevisao.value = true
  irPara(ETAPAS.indexOf(e))
}

// Sobe para o topo do cartão no celular quando a etapa muda.
watch(indice, () => {
  const topo = caixa.value?.getBoundingClientRect().top ?? 0
  if (topo < 0) caixa.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
})

// ---- Curso --------------------------------------------------------------------
const cursoEscolhido = computed(() => props.cursos.find(c => c.id === form.cursoId) ?? null)
const outroCurso = computed(() => form.cursoId === OUTRO_CURSO)
watch(cursoEscolhido, c => emit('curso', c))

// O curso marcado saiu da lista (a equipe encerrou as matrículas ou tirou do
// site enquanto a pessoa preenchia): desmarca, avisa e volta para a escolha.
watch(() => props.cursos.map(c => c.id).join(','), () => {
  if (!form.cursoId || form.cursoId === OUTRO_CURSO || resultado.value) return
  if (props.cursos.some(c => c.id === form.cursoId)) return
  form.cursoId = props.cursos.length === 1 && matricula ? props.cursos[0]!.id : ''
  if (form.cursoId) return
  erros.value = { ...erros.value, cursoId: 'Este curso acabou de sair das matrículas. Escolha outro para continuar.' }
  voltarParaRevisao.value = false
  irPara(ETAPAS.indexOf('curso'))
})

/** Linha curta abaixo do nome: "30 horas · início 18/01" (pré-matrícula: o subtítulo). */
function linhaDoCurso(c: CursoPublico) {
  if (!matricula) return c.subtitulo ?? ''
  const partes = [c.cargaHoras && `${c.cargaHoras} horas`, c.inicio && `início ${formatarDia(c.inicio).slice(0, 5)}`]
  return partes.filter(Boolean).join(' · ') || 'Pix ou cartão de crédito'
}

function escolher(id: string) {
  form.cursoId = id
  if (id === OUTRO_CURSO) nextTick(() => caixa.value?.querySelector<HTMLInputElement>('input[name="curso_sugerido"]')?.focus())
}

// ---- Endereço -----------------------------------------------------------------
const { buscando: buscandoCep, buscar: buscarCep } = useBuscaCep()
const cepAchado = ref(false)
const cepNaoAchado = ref(false)
const editarEndereco = ref(false)
const cepCompleto = computed(() => form.cep.replace(/\D/g, '').length === 8)
const opcoesUf = UFS.map(uf => ({ valor: uf, rotulo: uf }))

watch(() => form.cep, async (cep) => {
  cepAchado.value = false
  cepNaoAchado.value = false
  if (cep.replace(/\D/g, '').length !== 8) return
  const endereco = await buscarCep(cep)
  if (form.cep !== cep) return
  if (!endereco || !endereco.cidade) {
    cepNaoAchado.value = true
    editarEndereco.value = true
    return
  }
  form.rua = endereco.rua || form.rua
  form.bairro = endereco.bairro || form.bairro
  form.cidade = endereco.cidade
  form.uf = endereco.uf || form.uf
  cepAchado.value = true
  // CEP geral da cidade (sem rua): pede rua e bairro.
  editarEndereco.value = !endereco.rua || !endereco.bairro
  await nextTick()
  caixa.value?.querySelector<HTMLInputElement>(editarEndereco.value ? 'input[name="rua"]' : 'input[name="numero"]')?.focus()
})

const linhaEndereco = computed(() => {
  const partes = [form.rua.trim() && `${form.rua.trim()}${form.numero.trim() ? `, ${form.numero.trim()}` : ''}`, form.complemento.trim()]
  return partes.filter(Boolean).join(' · ')
})
const linhaCidade = computed(() => [form.bairro.trim(), form.cidade.trim() && `${form.cidade.trim()}/${form.uf}`].filter(Boolean).join(' · '))

// ---- Textos ---------------------------------------------------------------------
const primeiroNome = computed(() => form.nome.trim().split(/\s+/)[0] ?? '')
const titulo = computed(() => {
  switch (etapa.value) {
    case 'curso': return matricula ? (props.cursos.length === 1 ? 'Confira o seu curso' : 'Qual curso você quer fazer?') : 'Qual curso você gostaria de fazer?'
    case 'nome': return 'Qual é o seu nome completo?'
    case 'whatsapp': return primeiroNome.value ? `Prazer, ${primeiroNome.value}! Qual é o seu WhatsApp e o seu e-mail?` : 'Qual é o seu WhatsApp e o seu e-mail?'
    case 'cpf': return 'Qual é o seu CPF?'
    case 'endereco': return 'Qual é o seu endereço?'
    default: return 'Confira tudo antes de enviar'
  }
})
const ajuda = computed(() => {
  switch (etapa.value) {
    case 'curso':
      if (!matricula) return 'Escolha um curso ou conte qual você procura.'
      return props.cursos.length === 1 ? 'Se estiver certo, toque em "Continuar".' : 'Toque no curso que você quer fazer.'
    case 'nome': return 'Do jeito que está no seu documento.'
    case 'whatsapp': return 'É por eles que a equipe fala com você. No WhatsApp, não esqueça o DDD.'
    case 'cpf': return 'São 11 números. Usamos para registrar a sua matrícula.'
    case 'endereco': return 'Digite o CEP que a gente completa o resto.'
    default: return 'Se algo estiver errado, toque em "Alterar".'
  }
})
const ICONES: Record<Etapa, string> = {
  curso: 'fa-graduation-cap', nome: 'fa-user', whatsapp: 'fa-whatsapp', cpf: 'fa-id-card', endereco: 'fa-location-dot', revisao: 'fa-clipboard-check'
}
/** Nome do passo, como aparece em "Passo 2 de 6 — Seu nome". */
const NOMES: Record<Etapa, string> = {
  curso: 'O curso', nome: 'Seu nome', whatsapp: 'Seu contato', cpf: 'Seu CPF', endereco: 'Seu endereço', revisao: 'Conferir e enviar'
}
const botao = computed(() => {
  if (etapa.value !== 'revisao') return voltarParaRevisao.value ? 'Salvar e conferir' : 'Continuar'
  if (erroGeral.value) return 'Tentar novamente'
  return matricula ? 'Ir para o pagamento' : 'Enviar pré-matrícula'
})

/**
 * Erro em palavras mais simples, com exemplo. O texto original vem da
 * validação (a mesma do servidor); o que não estiver aqui aparece como veio.
 */
const AVISOS: Record<string, string> = {
  'Escolha um curso.': 'Toque no curso que você quer fazer.',
  'Informe nome e sobrenome.': 'Escreva o nome e o sobrenome. Exemplo: Maria da Silva.',
  'Informe o WhatsApp com DDD.': 'Confira o número. Escreva o DDD e o número, como (11) 98765-4321.',
  'Informe o seu e-mail.': 'Escreva o seu e-mail. Exemplo: maria@gmail.com.',
  'Informe o CPF.': 'Escreva o seu CPF. São 11 números.',
  'CPF inválido. Confira os números.': 'Esse CPF não está certo. Confira os 11 números.',
  'Informe o CEP.': 'Escreva o seu CEP. São 8 números.',
  'O CEP tem 8 números.': 'O CEP tem 8 números. Confira, por favor.'
}
function aviso(campo: CampoInscricao): string | undefined {
  const texto = erros.value[campo]
  return texto ? (AVISOS[texto] ?? texto) : undefined
}
</script>

<template>
  <div ref="caixa" class="scroll-mt-20 sm:scroll-mt-24">
    <div class="cartao-site relative overflow-hidden" :class="{ tremer }">
      <!-- Onde a pessoa está: "Passo 2 de 6 — Seu nome" e a barra -->
      <div class="topo-etapas border-b border-slate-900/[0.07] px-5 py-3.5 sm:px-6">
        <div class="flex items-center gap-2.5">
          <span
            :key="etapa"
            class="icone-etapa flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-600/15"
            aria-hidden="true"
          >
            <i :class="[etapa === 'whatsapp' ? 'fa-brands' : 'fa-solid', ICONES[etapa]]" class="text-[13px]" />
          </span>
          <p class="min-w-0 text-sm text-slate-600">
            Passo <span class="tabular-nums">{{ indice + 1 }}</span> de <span class="tabular-nums">{{ ETAPAS.length }}</span>
            <span aria-hidden="true"> — </span>
            <span class="font-medium text-slate-950">{{ NOMES[etapa] }}</span>
          </p>
        </div>
        <div class="mt-2.5 flex gap-1" aria-hidden="true">
          <span v-for="(e, i) in ETAPAS" :key="e" class="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
            <span class="block h-full origin-left rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 transition-transform duration-500 ease-out" :class="i <= indice ? 'scale-x-100' : 'scale-x-0'" />
          </span>
        </div>
      </div>
      <p class="sr-only" aria-live="polite">Passo {{ indice + 1 }} de {{ ETAPAS.length }}: {{ titulo }}</p>

      <div class="p-5 sm:p-6">
        <form novalidate @submit.prevent="avancar">
          <Transition :name="direcao" mode="out-in" @after-enter="focarCampo">
            <div :key="etapa">
              <!-- Pergunta da etapa -->
              <h2 class="text-xl font-medium leading-snug tracking-[-0.015em] text-slate-950 sm:text-[22px]">{{ titulo }}</h2>
              <p class="mt-1 text-[15px] leading-snug text-slate-600">{{ ajuda }}</p>

              <div class="mt-4">
                <!-- 1. Curso -->
                <template v-if="etapa === 'curso'">
                  <div role="radiogroup" :aria-label="matricula ? 'Curso' : 'Curso de interesse'" class="space-y-2.5">
                    <!-- Cada curso com a cor da sua turma (a mesma do início): faixa
                         na lateral, degradê bem leve no fundo e sombra colorida. -->
                    <button
                      v-for="(curso, i) in props.cursos"
                      :key="curso.id"
                      type="button"
                      role="radio"
                      :aria-checked="form.cursoId === curso.id"
                      class="opcao opcao-curso relative flex min-h-[56px] w-full items-center gap-3 overflow-hidden rounded-xl py-3 pl-5 pr-4 text-left focus-visible:outline-none"
                      :class="{ escolhida: form.cursoId === curso.id }"
                      :style="{ '--tom': tomDaTurma(i).rgb }"
                      @click="escolher(curso.id)"
                    >
                      <span class="faixa-opcao absolute inset-y-0 left-0 w-1 bg-gradient-to-b" :class="tomDaTurma(i).faixa" aria-hidden="true" />
                      <span
                        class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors"
                        :class="form.cursoId === curso.id ? ['marcado border-transparent bg-gradient-to-br', tomDaTurma(i).faixa] : 'border-slate-400 bg-white'"
                        aria-hidden="true"
                      >
                        <i v-if="form.cursoId === curso.id" class="fa-solid fa-check text-[9px] text-white" />
                      </span>
                      <span class="min-w-0 flex-1">
                        <span class="block break-words text-[15px] font-medium leading-snug text-slate-950">{{ curso.nome }}</span>
                        <span v-if="linhaDoCurso(curso)" class="mt-0.5 block text-sm leading-snug text-slate-600">{{ linhaDoCurso(curso) }}</span>
                        <span v-if="matricula && textoParcelas(curso)" class="block text-sm leading-snug" :class="tomDaTurma(i).texto">ou até {{ textoParcelas(curso) }}</span>
                        <span v-if="matricula && situacaoVagas(curso)?.tipo === 'poucas'" class="mt-1 flex items-center gap-1.5 text-xs text-amber-700">
                          <i class="fa-solid fa-fire text-[10px] text-amber-500" aria-hidden="true" />
                          {{ situacaoVagas(curso)!.texto }}
                        </span>
                      </span>
                      <span v-if="matricula" class="shrink-0 text-base font-medium tracking-tight text-slate-950 tabular-nums">{{ formatarMoeda(curso.valor) }}</span>
                    </button>

                    <button
                      v-if="!matricula"
                      type="button"
                      role="radio"
                      :aria-checked="outroCurso"
                      class="opcao flex min-h-[56px] w-full items-center gap-3 rounded-xl border border-dashed bg-white px-4 py-3 text-left transition-[border-color,box-shadow,background-color] duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-500/20"
                      :class="outroCurso ? 'border-violet-600 bg-violet-50/50 shadow-[0_0_0_1px_theme(colors.violet.600)]' : 'border-slate-400 hover:border-slate-500'"
                      @click="escolher(OUTRO_CURSO)"
                    >
                      <span
                        class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors"
                        :class="outroCurso ? 'marcado border-violet-600 bg-violet-600' : 'border-slate-400 bg-white'"
                        aria-hidden="true"
                      >
                        <i v-if="outroCurso" class="fa-solid fa-check text-[9px] text-white" />
                      </span>
                      <span class="flex-1">
                        <span class="block text-[15px] font-medium leading-snug text-slate-950">Outro curso</span>
                        <span class="mt-0.5 block text-sm leading-snug text-slate-600">Conte o que você quer aprender</span>
                      </span>
                      <i class="fa-regular fa-lightbulb text-slate-500" aria-hidden="true" />
                    </button>
                  </div>

                  <Transition name="abrir">
                    <InscricaoCampo
                      v-if="outroCurso"
                      v-model="form.cursoSugerido"
                      class="mt-4"
                      label="Qual curso você gostaria de fazer?"
                      name="curso_sugerido"
                      placeholder="Ex.: Marketing digital"
                      tamanho="grande"
                      enterkeyhint="next"
                      autocapitalize="sentences"
                      :maxlength="200"
                      :erro="aviso('cursoSugerido')"
                    />
                  </Transition>
                  <p v-if="erros.cursoId" class="mt-2.5 flex items-start gap-1.5 text-sm leading-snug text-red-700" role="alert">
                    <i class="fa-solid fa-circle-exclamation mt-[3px] shrink-0 text-[13px]" aria-hidden="true" />
                    <span>{{ aviso('cursoId') }}</span>
                  </p>
                </template>

                <!-- 2. Nome -->
                <InscricaoCampo
                  v-else-if="etapa === 'nome'"
                  v-model="form.nome"
                  label="Nome completo"
                  ocultar-rotulo
                  name="nome"
                  placeholder="Ex.: Maria da Silva"
                  autocomplete="name"
                  autocapitalize="words"
                  tamanho="grande"
                  enterkeyhint="next"
                  :maxlength="120"
                  :erro="aviso('nome')"
                />

                <!-- 3. WhatsApp e e-mail -->
                <div v-else-if="etapa === 'whatsapp'" class="space-y-4">
                <InscricaoCampo
                  v-model="form.whatsapp"
                  label="WhatsApp com DDD"
                  name="whatsapp"
                  type="tel"
                  inputmode="numeric"
                  placeholder="(11) 98765-4321"
                  autocomplete="tel-national"
                  tamanho="grande"
                  enterkeyhint="next"
                  :formatar="formatarTelefone"
                  :erro="aviso('whatsapp')"
                />
                <div>
                  <InscricaoCampo
                    v-model="form.email"
                    label="E-mail"
                    name="email"
                    type="email"
                    inputmode="email"
                    placeholder="maria@gmail.com"
                    autocomplete="email"
                    autocapitalize="off"
                    :maxlength="254"
                    tamanho="grande"
                    enterkeyhint="next"
                    :erro="aviso('email')"
                  />
                  <p class="mt-1.5 text-[13px] leading-snug text-slate-600">É por ele que você recebe a confirmação e os avisos da sua turma. Não tem e-mail? Pode usar o de alguém da família.</p>
                </div>
                </div>

                <!-- 4. CPF -->
                <InscricaoCampo
                  v-else-if="etapa === 'cpf'"
                  v-model="form.cpf"
                  label="CPF"
                  ocultar-rotulo
                  name="cpf"
                  inputmode="numeric"
                  placeholder="000.000.000-00"
                  tamanho="grande"
                  enterkeyhint="next"
                  :formatar="formatarCpf"
                  :erro="aviso('cpf')"
                />

                <!-- 5. Endereço -->
                <div v-else-if="etapa === 'endereco'" class="space-y-3">
                  <div>
                    <InscricaoCampo
                      v-model="form.cep"
                      label="CEP"
                      name="cep"
                      inputmode="numeric"
                      placeholder="00000-000"
                      autocomplete="postal-code"
                      tamanho="grande"
                      enterkeyhint="next"
                      :formatar="formatarCep"
                      :carregando="buscandoCep"
                      :erro="aviso('cep')"
                    />
                    <a
                      href="https://buscacepinter.correios.com.br/app/endereco/index.php"
                      target="_blank"
                      rel="noopener"
                      class="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-violet-700 underline underline-offset-4 hover:text-violet-800"
                    >
                      Não sei meu CEP
                      <i class="fa-solid fa-arrow-up-right-from-square text-[11px]" aria-hidden="true" />
                      <span class="sr-only">(abre o site dos Correios)</span>
                    </a>
                  </div>

                  <p v-if="buscandoCep" class="flex items-center gap-2 text-sm text-slate-700" role="status">
                    <i class="fa-solid fa-circle-notch fa-spin text-violet-600" aria-hidden="true" />
                    Procurando seu endereço...
                  </p>
                  <p v-else-if="cepNaoAchado" class="flex items-start gap-2 rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm leading-snug text-amber-900 ring-1 ring-inset ring-amber-600/25" role="status">
                    <i class="fa-solid fa-circle-info mt-[3px] shrink-0 text-[13px]" aria-hidden="true" />
                    <span>Não achamos esse CEP. Preencha o endereço abaixo.</span>
                  </p>

                  <Transition name="abrir">
                    <div v-if="cepAchado && !editarEndereco" class="achado flex items-center gap-3 rounded-xl bg-emerald-50/70 px-3.5 py-3 ring-1 ring-inset ring-emerald-600/25">
                      <span class="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-700 ring-1 ring-inset ring-emerald-600/25 sm:flex" aria-hidden="true">
                        <i class="fa-solid fa-location-dot text-sm" />
                      </span>
                      <div class="min-w-0 flex-1">
                        <p class="flex items-center gap-1.5 text-[13px] font-medium text-emerald-800">
                          <i class="fa-solid fa-circle-check text-xs" aria-hidden="true" />
                          Endereço encontrado
                        </p>
                        <p class="mt-0.5 break-words text-[15px] leading-snug text-slate-950">{{ form.rua }}</p>
                        <p class="break-words text-sm text-slate-700">{{ form.bairro }} · {{ form.cidade }}/{{ form.uf }}</p>
                      </div>
                      <button
                        type="button"
                        class="min-h-[44px] shrink-0 rounded-lg bg-white px-3 text-sm text-violet-700 ring-1 ring-inset ring-violet-600/25 transition-colors hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                        @click="editarEndereco = true"
                      >
                        Corrigir
                      </button>
                    </div>
                  </Transition>

                  <Transition name="abrir">
                    <div v-if="editarEndereco" class="grid gap-3 sm:grid-cols-6">
                      <InscricaoCampo v-model="form.rua" class="sm:col-span-6" label="Rua" name="rua" autocomplete="address-line1" :maxlength="200" :erro="aviso('rua')" />
                      <InscricaoCampo v-model="form.bairro" class="sm:col-span-6" label="Bairro" name="bairro" :maxlength="100" :erro="aviso('bairro')" />
                      <InscricaoCampo v-model="form.cidade" class="sm:col-span-4" label="Cidade" name="cidade" autocomplete="address-level2" :maxlength="100" :erro="aviso('cidade')" />
                      <InscricaoCampoSelecao v-model="form.uf" class="sm:col-span-2" label="Estado (UF)" name="uf" placeholder="UF" autocomplete="address-level1" :opcoes="opcoesUf" :erro="aviso('uf')" />
                    </div>
                  </Transition>

                  <Transition name="abrir">
                    <div v-if="cepCompleto && !buscandoCep" class="grid grid-cols-5 gap-3">
                      <InscricaoCampo v-model="form.numero" class="col-span-2" label="Número" name="numero" inputmode="numeric" enterkeyhint="next" :maxlength="20" :erro="aviso('numero')" />
                      <InscricaoCampo v-model="form.complemento" class="col-span-3" label="Complemento (opcional)" name="complemento" placeholder="Apto, bloco..." autocomplete="address-line2" enterkeyhint="next" :maxlength="100" :erro="aviso('complemento')" />
                    </div>
                  </Transition>
                </div>

                <!-- 6. Revisão -->
                <div v-else class="space-y-3">
                  <dl class="divide-y divide-slate-900/[0.08] overflow-hidden rounded-xl ring-1 ring-inset ring-slate-900/10">
                    <div class="flex items-center gap-3 bg-slate-50 px-4 py-3">
                      <div class="min-w-0 flex-1">
                        <dt class="text-[13px] text-slate-600">{{ matricula ? 'Curso' : 'Curso de interesse' }}</dt>
                        <dd class="break-words text-[15px] font-medium leading-snug text-slate-950">{{ outroCurso ? form.cursoSugerido : cursoEscolhido?.nome }}</dd>
                        <dd v-if="matricula && cursoEscolhido" class="mt-0.5 text-lg font-medium tracking-tight text-slate-950 tabular-nums">{{ formatarMoeda(cursoEscolhido.valor) }}</dd>
                      </div>
                      <button v-if="props.cursos.length > 1 || !matricula" type="button" class="botao-alterar" @click="alterar('curso')">
                        Alterar<span class="sr-only"> o curso</span>
                      </button>
                    </div>
                    <div class="flex items-center gap-3 px-4 py-3">
                      <div class="min-w-0 flex-1">
                        <dt class="text-[13px] text-slate-600">Nome</dt>
                        <dd class="break-words text-[15px] leading-snug text-slate-950">{{ form.nome }}</dd>
                      </div>
                      <button type="button" class="botao-alterar" @click="alterar('nome')">
                        Alterar<span class="sr-only"> o nome</span>
                      </button>
                    </div>
                    <div class="flex items-center gap-3 px-4 py-3">
                      <div class="min-w-0 flex-1">
                        <dt class="text-[13px] text-slate-600">WhatsApp</dt>
                        <dd class="text-[15px] text-slate-950 tabular-nums">{{ form.whatsapp }}</dd>
                      </div>
                      <button type="button" class="botao-alterar" @click="alterar('whatsapp')">
                        Alterar<span class="sr-only"> o WhatsApp</span>
                      </button>
                    </div>
                    <div class="flex items-center gap-3 px-4 py-3">
                      <div class="min-w-0 flex-1">
                        <dt class="text-[13px] text-slate-600">E-mail</dt>
                        <dd class="break-all text-[15px] text-slate-950">{{ form.email.trim() }}</dd>
                      </div>
                      <button type="button" class="botao-alterar" @click="alterar('whatsapp')">
                        Alterar<span class="sr-only"> o e-mail</span>
                      </button>
                    </div>
                    <template v-if="matricula">
                      <div class="flex items-center gap-3 px-4 py-3">
                        <div class="min-w-0 flex-1">
                          <dt class="text-[13px] text-slate-600">CPF</dt>
                          <dd class="text-[15px] text-slate-950 tabular-nums">{{ form.cpf }}</dd>
                        </div>
                        <button type="button" class="botao-alterar" @click="alterar('cpf')">
                          Alterar<span class="sr-only"> o CPF</span>
                        </button>
                      </div>
                      <div class="flex items-center gap-3 px-4 py-3">
                        <div class="min-w-0 flex-1">
                          <dt class="text-[13px] text-slate-600">Endereço</dt>
                          <dd class="break-words text-[15px] leading-snug text-slate-950">{{ linhaEndereco }}</dd>
                          <dd class="break-words text-sm text-slate-700">{{ linhaCidade }} · <span class="whitespace-nowrap">CEP {{ form.cep }}</span></dd>
                        </div>
                        <button type="button" class="botao-alterar" @click="alterar('endereco')">
                          Alterar<span class="sr-only"> o endereço</span>
                        </button>
                      </div>
                    </template>
                  </dl>

                  <p class="flex gap-2 text-[13px] leading-relaxed text-slate-600">
                    <i class="fa-solid fa-shield-halved mt-[3px] text-emerald-600" aria-hidden="true" />
                    <span>Ao enviar, você concorda que a {{ APP.nome }} use estes dados para acompanhar sua solicitação e entrar em contato com você.</span>
                  </p>

                  <p v-if="erroGeral" role="alert" class="flex items-start gap-2 rounded-lg bg-red-50 px-3.5 py-2.5 text-sm leading-snug text-red-800 ring-1 ring-inset ring-red-600/25">
                    <i class="fa-solid fa-circle-exclamation mt-[3px] shrink-0 text-[13px]" aria-hidden="true" />
                    <span>{{ erroGeral }}</span>
                  </p>
                </div>
              </div>
            </div>
          </Transition>

          <!-- Botões: Voltar (com texto) e o principal -->
          <div class="mt-5 flex items-stretch gap-2.5">
            <button
              v-if="indice > 0"
              type="button"
              class="inline-flex min-h-[3rem] shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 text-[15px] text-slate-800 shadow-[0_1px_2px_rgb(15_23_42/0.05)] ring-1 ring-inset ring-slate-900/20 transition-colors hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-60"
              :disabled="enviando"
              @click="voltar"
            >
              <i class="fa-solid fa-arrow-left text-xs" aria-hidden="true" />
              Voltar
            </button>
            <button
              type="submit"
              class="botao-site botao-escuro group min-h-[3rem] flex-1 rounded-xl px-5 py-2.5 text-center leading-snug"
              :disabled="enviando"
            >
              <span v-if="enviando" class="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" />
              <span>{{ enviando ? 'Enviando...' : botao }}</span>
              <i v-if="!enviando && (etapa !== 'revisao' || (matricula && !erroGeral))" class="fa-solid fa-arrow-right text-sm transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          </div>
          <p class="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[13px] text-slate-600">
            <span class="inline-flex items-center gap-1.5">
              <i class="fa-solid fa-lock text-[11px] text-emerald-600" aria-hidden="true" />
              Seus dados estão protegidos
            </span>
            <!-- Só em computador (mouse e teclado); no celular não faz sentido. -->
            <span class="so-teclado items-center gap-1.5 text-slate-500" aria-hidden="true">
              · ou aperte <kbd class="rounded bg-white px-1.5 py-0.5 font-marca text-[11px] text-slate-700 shadow-[0_1px_0_rgb(15_23_42/0.08)] ring-1 ring-inset ring-slate-900/15">Enter ↵</kbd>
            </span>
          </p>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Topo do cartão (Passo X de Y): um tom violeta bem leve que some para o branco. */
.topo-etapas {
  background-image:
    radial-gradient(90% 180% at 0% 0%, rgb(139 92 246 / 0.10), transparent 60%),
    radial-gradient(70% 160% at 100% 0%, rgb(217 70 239 / 0.07), transparent 60%);
}

/* Opção de curso: fundo com a cor da turma (--tom) bem suave, faixa na
   lateral e sombra colorida. Escolhida: contorno e cor mais fortes. */
.opcao-curso {
  background-color: #fff;
  background-image:
    radial-gradient(140% 170% at 0% 0%, rgb(var(--tom) / 0.08), transparent 55%),
    linear-gradient(120deg, transparent 45%, rgb(var(--tom) / 0.06));
  box-shadow:
    0 0 0 1px rgb(15 23 42 / 0.1),
    0 1px 2px rgb(15 23 42 / 0.05),
    0 8px 18px -12px rgb(var(--tom) / 0.4);
  transition: box-shadow 0.2s ease, transform 0.2s ease;
}
.faixa-opcao {
  opacity: 0.45;
  transition: opacity 0.2s ease;
}
@media (hover: hover) {
  .opcao-curso:not(.escolhida):hover {
    box-shadow:
      0 0 0 1px rgb(var(--tom) / 0.4),
      0 2px 4px rgb(15 23 42 / 0.05),
      0 14px 26px -14px rgb(var(--tom) / 0.5);
  }
  .opcao-curso:hover .faixa-opcao {
    opacity: 0.8;
  }
}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .opcao-curso:not(.escolhida):hover {
    transform: translateY(-1px);
  }
}
.opcao-curso.escolhida {
  background-image:
    radial-gradient(140% 170% at 0% 0%, rgb(var(--tom) / 0.16), transparent 58%),
    linear-gradient(120deg, rgb(var(--tom) / 0.03) 30%, rgb(var(--tom) / 0.11));
  box-shadow:
    0 0 0 2px rgb(var(--tom)),
    0 16px 30px -16px rgb(var(--tom) / 0.65);
}
.opcao-curso.escolhida .faixa-opcao {
  opacity: 1;
}
.opcao-curso:focus-visible {
  box-shadow:
    0 0 0 2px rgb(var(--tom)),
    0 0 0 6px rgb(var(--tom) / 0.2);
}

/* Troca de etapa: desliza para o lado em que a pessoa está indo. */
.frente-enter-active,
.frente-leave-active,
.tras-enter-active,
.tras-leave-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}
.frente-enter-from,
.tras-leave-to {
  opacity: 0;
  transform: translateX(32px);
}
.frente-leave-to,
.tras-enter-from {
  opacity: 0;
  transform: translateX(-32px);
}

/* Bloco que aparece (outro curso, endereço, número). */
.abrir-enter-active,
.abrir-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}
.abrir-enter-from,
.abrir-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

/* Ícone do passo entra com um pulinho a cada troca; o check do curso "estala". */
.icone-etapa {
  animation: pulinho 0.45s ease-out;
}
.marcado {
  animation: estalo 0.3s ease-out;
}
.achado {
  animation: achou 0.5s ease-out;
}

/* Erro: o cartão balança. */
.tremer {
  animation: tremer 0.42s ease-in-out;
}

/* "ou aperte Enter": só com mouse e teclado. */
.so-teclado {
  display: none;
}
@media (hover: hover) and (pointer: fine) {
  .so-teclado {
    display: inline-flex;
  }
}

/* "Alterar" da revisão: alvo de 44px com contorno leve, sem aumentar a linha. */
.botao-alterar {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  min-height: 2.75rem;
  margin: -0.375rem -0.25rem -0.375rem 0;
  border-radius: 0.5rem;
  padding: 0 0.75rem;
  font-size: 0.875rem;
  color: theme('colors.violet.700');
  transition: background-color 0.15s ease;
}
.botao-alterar:hover {
  background: theme('colors.violet.50');
}
.botao-alterar:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px theme('colors.violet.500');
}

@keyframes pulinho {
  0% { transform: scale(0.6) rotate(-8deg); opacity: 0; }
  60% { transform: scale(1.08) rotate(2deg); opacity: 1; }
  100% { transform: scale(1) rotate(0); }
}
@keyframes estalo {
  0% { transform: scale(0.5); }
  70% { transform: scale(1.2); }
  100% { transform: scale(1); }
}
@keyframes achou {
  0% { box-shadow: 0 0 0 0 rgb(22 163 74 / 0.35); }
  100% { box-shadow: 0 0 0 12px rgb(22 163 74 / 0); }
}
@keyframes tremer {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-7px); }
  40% { transform: translateX(7px); }
  60% { transform: translateX(-4px); }
  80% { transform: translateX(4px); }
}
@media (prefers-reduced-motion: reduce) {
  .frente-enter-active,
  .frente-leave-active,
  .tras-enter-active,
  .tras-leave-active,
  .abrir-enter-active,
  .abrir-leave-active {
    transition: opacity 0.15s ease;
  }
  .frente-enter-from,
  .frente-leave-to,
  .tras-enter-from,
  .tras-leave-to,
  .abrir-enter-from,
  .abrir-leave-to {
    transform: none;
  }
  .icone-etapa,
  .marcado,
  .achado,
  .tremer {
    animation: none !important;
  }
}
</style>
