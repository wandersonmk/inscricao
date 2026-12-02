<script setup lang="ts">
// Cadastro e edição de curso (<PainelCursoModal />), em seções:
// Curso · Pagamento (valor, parcelas, link e Pix direto) · Turma · Onde aparece.
// Matrícula aberta exige valor e link de pagamento (Pix e cartão).
// Chave Pix: depois da matrícula a pessoa copia a chave e manda o comprovante
// pelo WhatsApp informado aqui.
const aberto = defineModel<boolean>({ default: false })

const props = defineProps<{ curso: Curso | null }>()
const emit = defineEmits<{ salvo: [curso: Curso] }>()

const supabase = useSupabase()

type CampoErro = 'nome' | 'valor' | 'link' | 'ordem' | 'subtitulo' | 'carga' | 'encontros' | 'inicio'
  | 'agenda' | 'horario' | 'nivel' | 'professor' | 'parcelas' | 'parcelasMax' | 'chavePix' | 'pixTitular' | 'whatsappComprovante'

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
const erros = ref<Partial<Record<CampoErro, string>>>({})
const erroGeral = ref('')
const salvando = ref(false)

// Abriu: carrega o curso escolhido (ou limpa, para um curso novo).
watch(aberto, (agora) => {
  if (!agora) return
  const c = props.curso
  campoNome.value = c?.nome ?? ''
  campoValor.value = valorParaCampo(c?.valor)
  campoLink.value = c?.link_pagamento ?? ''
  campoPre.value = c?.mostrar_na_pre_matricula ?? true
  campoMatricula.value = c?.matricula_aberta ?? false
  campoOrdem.value = String(c?.ordem ?? 0)
  campoSubtitulo.value = c?.subtitulo ?? ''
  campoCarga.value = c?.carga_horas ? String(c.carga_horas) : ''
  campoEncontros.value = c?.encontros ? String(c.encontros) : ''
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
  erros.value = {}
  erroGeral.value = ''
})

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
  else if (campoMatricula.value && valor === null) e.valor = 'Para abrir a matrícula, informe o valor.'
  const link = campoLink.value.trim()
  // Opcional: o site cobra pelo Asaas; o link só aparece se o Asaas falhar.
  if (link && !/^https:\/\/\S+$/i.test(link)) e.link = 'O link precisa começar com https://'
  if (!/^-?\d+$/.test(campoOrdem.value.trim())) e.ordem = 'Use um número inteiro.'

  const subtitulo = lerTexto(campoSubtitulo.value, 160)
  if (subtitulo === undefined) e.subtitulo = 'Use de 2 a 160 caracteres.'
  const carga = lerInteiro(campoCarga.value, 1, 1000)
  if (carga === undefined) e.carga = 'Número de horas (ex.: 30).'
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
      inicio: inicio ?? null,
      agenda: agenda ?? null,
      horario: horario ?? null,
      nivel: nivel ?? null,
      professor: professor ?? null,
      parcelas,
      parcelas_max: parcelasMax,
      chave_pix: chavePix ?? null,
      pix_titular: pixTitular ?? null,
      whatsapp_comprovante: whatsappComprovante || null
    }
  }
}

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
  const { ok, dados } = validar()
  if (!ok) return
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
    : supabase.from('academy_cursos').insert(linha)
  const { data, error } = await consulta.select('*').single()
  salvando.value = false
  if (error) {
    erroGeral.value = 'Não foi possível salvar o curso. Tente de novo.'
    return
  }
  emit('salvo', data as Curso)
  aberto.value = false
}
</script>

<template>
  <AppModal v-model="aberto" :titulo="props.curso ? 'Editar curso' : 'Novo curso'" largura="xl" :travado="salvando">
    <form id="form-curso" novalidate @submit.prevent="salvar">
      <div class="grid lg:grid-cols-2">
        <!-- Coluna 1: curso e pagamento -->
        <div class="divide-y divide-border lg:pr-7">
          <section class="space-y-3.5 pb-5">
            <PainelSecaoTitulo icone="fa-book-open" titulo="Curso" texto="Nome e frase que aparecem no site." />
            <AppInput v-model="campoNome" label="Nome do curso" :erro="erros.nome" />
            <AppInput v-model="campoSubtitulo" label="Frase abaixo do nome (opcional)" placeholder="Aplicativos profissionais com Inteligência Artificial" :erro="erros.subtitulo" />
          </section>

          <section class="space-y-3.5 py-5 lg:pb-0">
            <PainelSecaoTitulo icone="fa-wallet" titulo="Pagamento" texto="Valor, parcelas e onde a pessoa paga." />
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

            <AppInput
              v-model="campoLink"
              label="Link de pagamento reserva (InfinitePay, opcional)"
              type="url"
              inputmode="url"
              placeholder="https://"
              :erro="erros.link"
            />
            <p class="-mt-2 text-xs text-muted-foreground">O site cobra pelo Asaas. Este link só aparece se o Asaas estiver fora do ar.</p>

            <div class="space-y-3 rounded-xl border border-border bg-muted/40 p-3.5">
              <div class="flex items-start gap-2.5">
                <i class="fa-brands fa-pix mt-0.5 text-teal-600 dark:text-teal-300" aria-hidden="true" />
                <div>
                  <p class="text-sm">Pix direto <span class="text-xs text-muted-foreground">(opcional)</span></p>
                  <p class="text-xs text-muted-foreground">Depois da matrícula, a pessoa copia a chave e aparece o botão para mandar o comprovante pelo WhatsApp.</p>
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
          </section>
        </div>

        <!-- Coluna 2: turma e onde aparece -->
        <div class="divide-y divide-border border-t border-border lg:border-l lg:border-t-0 lg:pl-7">
          <section class="space-y-3.5 py-5 lg:pt-0">
            <PainelSecaoTitulo icone="fa-calendar-days" titulo="Turma" texto="Opcional: o site mostra só o que estiver preenchido." />
            <div class="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
              <AppInput v-model="campoCarga" label="Horas" inputmode="numeric" placeholder="30" :erro="erros.carga" />
              <AppInput v-model="campoEncontros" label="Encontros" inputmode="numeric" placeholder="10" :erro="erros.encontros" />
              <AppInput v-model="campoInicio" label="Início" inputmode="numeric" placeholder="18/01/2027" :formatar="formatarDataDigitada" :erro="erros.inicio" class="col-span-2 sm:col-span-1" />
            </div>
            <div class="grid gap-3.5 sm:grid-cols-[1fr_9rem]">
              <AppInput v-model="campoAgenda" label="Dias das aulas" placeholder="Segundas, quartas e sextas" :erro="erros.agenda" />
              <AppInput v-model="campoHorario" label="Horário" placeholder="18h às 21h" :erro="erros.horario" />
            </div>
            <div class="grid gap-3.5 sm:grid-cols-2">
              <AppInput v-model="campoNivel" label="Nível" placeholder="Iniciante" :erro="erros.nivel" />
              <AppInput v-model="campoProfessor" label="Professor" placeholder="Nome" :erro="erros.professor" />
            </div>
          </section>

          <section class="space-y-3.5 pt-5">
            <PainelSecaoTitulo icone="fa-eye" titulo="Onde aparece" texto="Em quais links o curso entra e em que ordem." />
            <div class="space-y-3 rounded-xl border border-border p-3.5">
              <label class="flex cursor-pointer items-start gap-3 text-sm">
                <input v-model="campoMatricula" type="checkbox" class="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-violet-500">
                <span>
                  Matrícula aberta
                  <span class="block text-xs text-muted-foreground">Aparece no site com o valor e o pagamento. Precisa de valor e link.</span>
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
      </div>

      <p v-if="erroGeral" role="alert" class="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-red-600 dark:text-red-300">
        {{ erroGeral }}
      </p>
    </form>

    <template #rodape>
      <AppButton variant="ghost" :disabled="salvando" @click="aberto = false">Cancelar</AppButton>
      <AppButton type="submit" form="form-curso" :loading="salvando">Salvar curso</AppButton>
    </template>
  </AppModal>
</template>
