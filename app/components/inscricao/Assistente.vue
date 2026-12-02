<script setup lang="ts">
// Inscrição em etapas (<InscricaoAssistente tipo cursos />): uma pergunta por
// tela, Enter avança, barra de progresso e revisão antes de enviar.
// Matrícula: curso → nome → WhatsApp → CPF → endereço → revisão.
// Pré-matrícula: curso (ou "Outro curso") → nome → WhatsApp → revisão.
import { APP } from '~/constants/app'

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
  whatsapp: ['whatsapp'],
  cpf: ['cpf'],
  endereco: ['cep', 'rua', 'numero', 'complemento', 'bairro', 'cidade', 'uf'],
  revisao: []
}

// Curso marcado de início: o do link ou, na matrícula, o único aberto.
const doLink = props.cursoInicial && props.cursos.some(c => c.id === props.cursoInicial) ? props.cursoInicial : ''
const unico = matricula && props.cursos.length === 1 ? props.cursos[0]!.id : ''

const { form, erros, erroGeral, enviando, resultado, enviar } = useInscricao(props.tipo, {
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
    case 'whatsapp': return primeiroNome.value ? `Prazer, ${primeiroNome.value}! Qual é o seu WhatsApp?` : 'Qual é o seu WhatsApp?'
    case 'cpf': return 'Qual é o seu CPF?'
    case 'endereco': return 'Qual é o seu endereço?'
    default: return 'Confira tudo antes de enviar'
  }
})
const ajuda = computed(() => {
  switch (etapa.value) {
    case 'curso': return matricula ? 'O valor aparece aqui, antes de você seguir.' : 'Escolha um curso ou conte qual você procura.'
    case 'nome': return 'Do jeito que está no seu documento.'
    case 'whatsapp': return 'É por ele que a equipe fala com você. Não esqueça o DDD.'
    case 'cpf': return 'Usamos para registrar a sua matrícula.'
    case 'endereco': return 'Digite o CEP que a gente completa o resto.'
    default: return 'Se algo estiver errado, toque em "Alterar".'
  }
})
const ICONES: Record<Etapa, string> = {
  curso: 'fa-graduation-cap', nome: 'fa-user', whatsapp: 'fa-whatsapp', cpf: 'fa-id-card', endereco: 'fa-location-dot', revisao: 'fa-clipboard-check'
}
const NOMES: Record<Etapa, string> = {
  curso: 'Curso', nome: 'Nome', whatsapp: 'WhatsApp', cpf: 'CPF', endereco: 'Endereço', revisao: 'Revisão'
}
const botao = computed(() => {
  if (etapa.value !== 'revisao') return voltarParaRevisao.value ? 'Salvar e voltar para a revisão' : 'Continuar'
  if (erroGeral.value) return 'Tentar novamente'
  return matricula ? 'Salvar matrícula e ir para pagamento' : 'Enviar pré-matrícula'
})
</script>

<template>
  <div ref="caixa" class="scroll-mt-24">
    <div class="cartao-site relative overflow-hidden" :class="{ tremer }">
      <div class="border-b border-slate-900/[0.06] px-5 py-4 sm:px-8">
        <div class="flex items-center justify-between gap-3">
          <p class="text-xs text-slate-500">
            Etapa <span class="tabular-nums text-slate-900">{{ indice + 1 }}</span> de <span class="tabular-nums">{{ ETAPAS.length }}</span>
            <span class="text-slate-300" aria-hidden="true"> · </span>
            <span class="text-slate-700">{{ NOMES[etapa] }}</span>
          </p>
          <AppSelo icone="fa-solid fa-lock" cor-icone="text-emerald-600">Dados protegidos</AppSelo>
        </div>
        <!-- Progresso em segmentos, um por etapa -->
        <div class="mt-3 flex gap-1.5" aria-hidden="true">
          <span v-for="(e, i) in ETAPAS" :key="e" class="h-1 flex-1 overflow-hidden rounded-full bg-slate-100">
            <span class="block h-full origin-left rounded-full bg-violet-600 transition-transform duration-500 ease-out" :class="i <= indice ? 'scale-x-100' : 'scale-x-0'" />
          </span>
        </div>
      </div>
      <p class="sr-only" aria-live="polite">Etapa {{ indice + 1 }} de {{ ETAPAS.length }}: {{ titulo }}</p>

      <div class="p-5 sm:p-8">
        <form novalidate @submit.prevent="avancar">
          <Transition :name="direcao" mode="out-in" @after-enter="focarCampo">
            <div :key="etapa">
              <!-- Cabeçalho da etapa -->
              <span class="icone-etapa flex h-11 w-11 items-center justify-center rounded-xl bg-violet-50 text-violet-600 ring-1 ring-inset ring-violet-600/10">
                <i :class="[etapa === 'whatsapp' ? 'fa-brands' : 'fa-solid', ICONES[etapa]]" aria-hidden="true" />
              </span>
              <h2 class="mt-5 text-2xl font-medium leading-tight tracking-[-0.02em] text-slate-950 sm:text-[28px]">{{ titulo }}</h2>
              <p class="mt-2 text-sm text-slate-500 sm:text-[15px]">{{ ajuda }}</p>

              <div class="mt-6">
                <!-- 1. Curso -->
                <template v-if="etapa === 'curso'">
                  <div role="radiogroup" :aria-label="matricula ? 'Curso' : 'Curso de interesse'" class="space-y-3">
                    <button
                      v-for="curso in props.cursos"
                      :key="curso.id"
                      type="button"
                      role="radio"
                      :aria-checked="form.cursoId === curso.id"
                      class="opcao group flex w-full items-center gap-4 rounded-xl border bg-white p-4 text-left transition-[border-color,box-shadow,background-color] duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-500/20"
                      :class="form.cursoId === curso.id
                        ? 'border-violet-600 bg-violet-50/40 shadow-[0_0_0_1px_theme(colors.violet.600)]'
                        : 'border-slate-200 shadow-[0_1px_2px_rgb(15_23_42/0.04)] hover:border-slate-300'"
                      @click="escolher(curso.id)"
                    >
                      <span
                        class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors"
                        :class="form.cursoId === curso.id ? 'marcado border-violet-600 bg-violet-600 text-white' : 'border-slate-300 bg-white'"
                      >
                        <span v-if="form.cursoId === curso.id" class="h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
                      </span>
                      <span class="min-w-0 flex-1">
                        <span class="block font-medium leading-snug text-slate-900">{{ curso.nome }}</span>
                        <span v-if="linhaDoCurso(curso)" class="mt-0.5 block text-xs text-slate-500">{{ linhaDoCurso(curso) }}</span>
                      </span>
                      <span v-if="matricula" class="shrink-0 text-right">
                        <span class="block text-lg font-medium tracking-tight text-slate-950 tabular-nums">{{ formatarMoeda(curso.valor) }}</span>
                        <span v-if="curso.parcelas && curso.parcelas > 1" class="block text-xs text-violet-700">até {{ curso.parcelas }}x sem juros</span>
                      </span>
                    </button>

                    <button
                      v-if="!matricula"
                      type="button"
                      role="radio"
                      :aria-checked="outroCurso"
                      class="opcao flex w-full items-center gap-4 rounded-xl border border-dashed bg-white p-4 text-left transition-[border-color,box-shadow,background-color] duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-500/20"
                      :class="outroCurso ? 'border-violet-600 bg-violet-50/40 shadow-[0_0_0_1px_theme(colors.violet.600)]' : 'border-slate-300 hover:border-slate-400'"
                      @click="escolher(OUTRO_CURSO)"
                    >
                      <span
                        class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors"
                        :class="outroCurso ? 'marcado border-violet-600 bg-violet-600 text-white' : 'border-slate-300 bg-white'"
                      >
                        <span v-if="outroCurso" class="h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
                      </span>
                      <span class="flex-1">
                        <span class="block font-medium text-slate-900">Outro curso</span>
                        <span class="mt-0.5 block text-xs text-slate-500">Conte o que você quer aprender</span>
                      </span>
                      <i class="fa-regular fa-lightbulb text-slate-400" aria-hidden="true" />
                    </button>
                  </div>

                  <Transition name="abrir">
                    <AppInput
                      v-if="outroCurso"
                      site
                      v-model="form.cursoSugerido"
                      class="mt-4"
                      label="Qual curso você gostaria de fazer?"
                      name="curso_sugerido"
                      placeholder="Ex.: Marketing digital"
                      tamanho="lg"
                      enterkeyhint="next"
                      :maxlength="200"
                      :erro="erros.cursoSugerido"
                    />
                  </Transition>
                  <p v-if="erros.cursoId" class="mt-3 text-sm text-red-600" role="alert">{{ erros.cursoId }}</p>
                </template>

                <!-- 2. Nome -->
                <AppInput
                  site
                  v-else-if="etapa === 'nome'"
                  v-model="form.nome"
                  label="Nome completo"
                  ocultar-rotulo
                  name="nome"
                  placeholder="Ex.: Maria da Silva"
                  autocomplete="name"
                  tamanho="lg"
                  enterkeyhint="next"
                  :maxlength="120"
                  :erro="erros.nome"
                />

                <!-- 3. WhatsApp -->
                <AppInput
                  site
                  v-else-if="etapa === 'whatsapp'"
                  v-model="form.whatsapp"
                  label="WhatsApp com DDD"
                  ocultar-rotulo
                  name="whatsapp"
                  type="tel"
                  inputmode="tel"
                  placeholder="(11) 98765-4321"
                  autocomplete="tel-national"
                  tamanho="lg"
                  enterkeyhint="next"
                  :formatar="formatarTelefone"
                  :erro="erros.whatsapp"
                />

                <!-- 4. CPF -->
                <AppInput
                  site
                  v-else-if="etapa === 'cpf'"
                  v-model="form.cpf"
                  label="CPF"
                  ocultar-rotulo
                  name="cpf"
                  inputmode="numeric"
                  placeholder="000.000.000-00"
                  tamanho="lg"
                  enterkeyhint="next"
                  :formatar="formatarCpf"
                  :erro="erros.cpf"
                />

                <!-- 5. Endereço -->
                <div v-else-if="etapa === 'endereco'" class="space-y-4">
                  <div class="relative">
                    <AppInput
                      site
                      v-model="form.cep"
                      label="CEP"
                      name="cep"
                      inputmode="numeric"
                      placeholder="00000-000"
                      autocomplete="postal-code"
                      tamanho="lg"
                      enterkeyhint="next"
                      :formatar="formatarCep"
                      :erro="erros.cep"
                    />
                    <span v-if="buscandoCep" class="pointer-events-none absolute right-4 top-[46px] text-violet-600" aria-hidden="true">
                      <i class="fa-solid fa-circle-notch fa-spin" />
                    </span>
                    <a
                      href="https://buscacepinter.correios.com.br/app/endereco/index.php"
                      target="_blank"
                      rel="noopener"
                      class="mt-1.5 inline-block text-xs text-violet-700 underline-offset-2 hover:underline"
                    >Não sei meu CEP</a>
                  </div>

                  <p v-if="buscandoCep" class="text-sm text-slate-500">Procurando seu endereço...</p>
                  <p v-else-if="cepNaoAchado" class="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-inset ring-amber-600/20">
                    <i class="fa-solid fa-circle-info mr-1" aria-hidden="true" />
                    Não achamos esse CEP. Preencha o endereço abaixo.
                  </p>

                  <Transition name="abrir">
                    <div v-if="cepAchado && !editarEndereco" class="achado flex items-start gap-3 rounded-xl bg-emerald-50/60 p-4 ring-1 ring-inset ring-emerald-600/20">
                      <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-600 ring-1 ring-inset ring-emerald-600/20">
                        <i class="fa-solid fa-location-dot text-sm" aria-hidden="true" />
                      </span>
                      <div class="min-w-0 flex-1 text-sm">
                        <AppSelo tom="sucesso" icone="fa-solid fa-check">Endereço encontrado</AppSelo>
                        <p class="mt-2 font-medium text-slate-900">{{ form.rua }}</p>
                        <p class="text-slate-500">{{ form.bairro }} · {{ form.cidade }}/{{ form.uf }}</p>
                      </div>
                      <button type="button" class="shrink-0 rounded-md px-2 py-1 text-xs text-violet-700 transition-colors hover:bg-violet-50" @click="editarEndereco = true">
                        Corrigir
                      </button>
                    </div>
                  </Transition>

                  <Transition name="abrir">
                    <div v-if="editarEndereco" class="grid gap-4 sm:grid-cols-6">
                      <AppInput site v-model="form.rua" class="sm:col-span-6" label="Rua" name="rua" autocomplete="address-line1" :maxlength="200" :erro="erros.rua" />
                      <AppInput site v-model="form.bairro" class="sm:col-span-6" label="Bairro" name="bairro" :maxlength="100" :erro="erros.bairro" />
                      <AppInput site v-model="form.cidade" class="sm:col-span-4" label="Cidade" name="cidade" autocomplete="address-level2" :maxlength="100" :erro="erros.cidade" />
                      <AppSelect site v-model="form.uf" class="sm:col-span-2" label="UF" name="uf" placeholder="UF" :opcoes="opcoesUf" :erro="erros.uf" />
                    </div>
                  </Transition>

                  <Transition name="abrir">
                    <div v-if="cepCompleto && !buscandoCep" class="grid grid-cols-5 gap-4">
                      <AppInput site v-model="form.numero" class="col-span-2" label="Número" name="numero" inputmode="numeric" enterkeyhint="next" :maxlength="20" :erro="erros.numero" />
                      <AppInput site v-model="form.complemento" class="col-span-3" label="Complemento (opcional)" name="complemento" placeholder="Apto, bloco..." enterkeyhint="next" :maxlength="100" :erro="erros.complemento" />
                    </div>
                  </Transition>
                </div>

                <!-- 6. Revisão -->
                <div v-else class="space-y-4">
                  <dl class="divide-y divide-slate-900/[0.06] overflow-hidden rounded-xl ring-1 ring-inset ring-slate-900/[0.08]">
                    <div class="flex items-start gap-3 bg-slate-50/70 p-4">
                      <div class="min-w-0 flex-1">
                        <dt class="text-xs text-slate-500">{{ matricula ? 'Curso' : 'Curso de interesse' }}</dt>
                        <dd class="mt-0.5 break-words font-medium text-slate-900">{{ outroCurso ? form.cursoSugerido : cursoEscolhido?.nome }}</dd>
                        <dd v-if="matricula && cursoEscolhido" class="mt-1.5 text-xl font-medium tracking-tight text-slate-950 tabular-nums">{{ formatarMoeda(cursoEscolhido.valor) }}</dd>
                      </div>
                      <button v-if="props.cursos.length > 1 || !matricula" type="button" class="botao-alterar" @click="alterar('curso')">Alterar</button>
                    </div>
                    <div class="flex items-start gap-3 p-4">
                      <div class="min-w-0 flex-1">
                        <dt class="text-xs text-slate-500">Nome</dt>
                        <dd class="mt-0.5 break-words text-slate-900">{{ form.nome }}</dd>
                      </div>
                      <button type="button" class="botao-alterar" @click="alterar('nome')">Alterar</button>
                    </div>
                    <div class="flex items-start gap-3 p-4">
                      <div class="min-w-0 flex-1">
                        <dt class="text-xs text-slate-500">WhatsApp</dt>
                        <dd class="mt-0.5 text-slate-900">{{ form.whatsapp }}</dd>
                      </div>
                      <button type="button" class="botao-alterar" @click="alterar('whatsapp')">Alterar</button>
                    </div>
                    <template v-if="matricula">
                      <div class="flex items-start gap-3 p-4">
                        <div class="min-w-0 flex-1">
                          <dt class="text-xs text-slate-500">CPF</dt>
                          <dd class="mt-0.5 text-slate-900">{{ form.cpf }}</dd>
                        </div>
                        <button type="button" class="botao-alterar" @click="alterar('cpf')">Alterar</button>
                      </div>
                      <div class="flex items-start gap-3 p-4">
                        <div class="min-w-0 flex-1">
                          <dt class="text-xs text-slate-500">Endereço</dt>
                          <dd class="mt-0.5 break-words text-slate-900">{{ linhaEndereco }}</dd>
                          <dd class="break-words text-sm text-slate-500">{{ linhaCidade }} · <span class="whitespace-nowrap">CEP {{ form.cep }}</span></dd>
                        </div>
                        <button type="button" class="botao-alterar" @click="alterar('endereco')">Alterar</button>
                      </div>
                    </template>
                  </dl>

                  <p class="flex gap-2 text-xs leading-relaxed text-slate-500">
                    <i class="fa-solid fa-shield-halved mt-0.5 text-emerald-600" aria-hidden="true" />
                    <span>Ao enviar, você concorda que a {{ APP.nome }} use estes dados para acompanhar sua solicitação e entrar em contato com você.</span>
                  </p>

                  <p v-if="erroGeral" role="alert" class="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-inset ring-red-600/20">
                    {{ erroGeral }}
                  </p>
                </div>
              </div>
            </div>
          </Transition>

          <!-- Botões -->
          <div class="mt-8 flex items-center gap-3">
            <button
              v-if="indice > 0"
              type="button"
              class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-slate-500 shadow-[0_1px_2px_rgb(15_23_42/0.05)] ring-1 ring-inset ring-slate-900/10 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
              aria-label="Voltar para a etapa anterior"
              :disabled="enviando"
              @click="voltar"
            >
              <i class="fa-solid fa-arrow-left" aria-hidden="true" />
            </button>
            <button
              type="submit"
              class="botao-site group min-h-[3rem] flex-1 rounded-xl px-5 py-2.5 text-center leading-snug"
              :disabled="enviando"
            >
              <span v-if="enviando" class="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden="true" />
              <span>{{ enviando ? 'Enviando...' : botao }}</span>
              <i v-if="!enviando && etapa !== 'revisao'" class="fa-solid fa-arrow-right text-sm transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          </div>
          <p class="mt-3 hidden text-center text-xs text-slate-400 sm:block">
            ou aperte <kbd class="rounded-md bg-white px-1.5 py-0.5 font-marca text-[11px] text-slate-600 shadow-[0_1px_0_rgb(15_23_42/0.08)] ring-1 ring-inset ring-slate-900/10">Enter ↵</kbd>
          </p>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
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

/* Ícone da etapa entra com um pulinho; o check do curso "estala". */
.frente-enter-active .icone-etapa,
.tras-enter-active .icone-etapa {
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

/* "Alterar" da revisão: botão discreto que ganha fundo no hover. */
.botao-alterar {
  flex-shrink: 0;
  border-radius: 0.375rem;
  padding: 0.25rem 0.5rem;
  margin: -0.25rem -0.5rem 0 0;
  font-size: 0.75rem;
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
