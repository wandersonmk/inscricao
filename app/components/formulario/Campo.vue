<script setup lang="ts">
// Um campo do formulário público (<FormularioCampo :campo v-model :erro />),
// de qualquer tipo de TIPOS_CAMPO. Feito para todo mundo, inclusive quem tem
// mais idade: letra de 16px ou mais (o celular não dá zoom), áreas de toque
// grandes, rótulo sempre visível e o erro logo abaixo, com ícone.
// `grande`: uma pergunta por vez (página pública), com a pergunta em letra
// grande e as opções com a tecla de atalho (A, B, C... / S e N).
// A cor vem de <FormularioMoldura> (variáveis --cor-forte, --cor-suave...).
const props = withDefaults(defineProps<{
  campo: CampoFormulario
  modelValue?: unknown
  erro?: string
  /** Prefixo dos ids da página (a prévia do painel usa outro). */
  prefixo?: string
  /** Pergunta sozinha na tela (etapas). */
  grande?: boolean
  /** Etapas numa caixa estreita (prévia do painel): letras um pouco menores. */
  compacto?: boolean
}>(), { modelValue: undefined, erro: undefined, prefixo: 'campo', grande: false, compacto: false })

const emit = defineEmits<{ 'update:modelValue': [valor: unknown] }>()

const id = computed(() => `${props.prefixo}-${props.campo.id}`)
const idAjuda = computed(() => `${id.value}-ajuda`)
const idErro = computed(() => `${id.value}-erro`)
const descritores = computed(() => [props.campo.ajuda ? idAjuda.value : '', props.erro ? idErro.value : ''].filter(Boolean).join(' ') || undefined)

const ehOpcoes = computed(() => ['escolha', 'multipla', 'sim_nao'].includes(props.campo.tipo))
const ehGrupo = computed(() => ehOpcoes.value || props.campo.tipo === 'escala')
const texto = computed(() => (props.modelValue === undefined || props.modelValue === null ? '' : String(props.modelValue)))
const marcadas = computed(() => (Array.isArray(props.modelValue) ? (props.modelValue as string[]) : []))
const notas = computed(() => {
  const min = props.campo.min ?? 0
  const max = Math.max(min + 1, props.campo.max ?? 10)
  return Array.from({ length: max - min + 1 }, (_, i) => min + i)
})

/** Opções de escolha, várias escolhas e sim/não, com a tecla de atalho. */
const itensOpcao = computed(() => {
  if (props.campo.tipo === 'sim_nao') {
    return [
      { chave: 'sim', rotulo: 'Sim', valor: true as unknown, tecla: 'S', marcado: props.modelValue === true },
      { chave: 'nao', rotulo: 'Não', valor: false as unknown, tecla: 'N', marcado: props.modelValue === false }
    ]
  }
  return (props.campo.opcoes ?? []).map((opcao, i) => ({
    chave: `${i}-${opcao}`,
    rotulo: opcao,
    valor: opcao as unknown,
    tecla: String.fromCharCode(65 + (i % 26)),
    marcado: props.campo.tipo === 'multipla' ? marcadas.value.includes(opcao) : props.modelValue === opcao
  }))
})

/** Atributos do campo de texto conforme o tipo (teclado certo no celular). */
const atributos = computed(() => {
  const porTipo: Partial<Record<TipoCampo, Record<string, string | number | boolean>>> = {
    nome: { type: 'text', autocomplete: 'name', autocapitalize: 'words', enterkeyhint: 'next', maxlength: 120 },
    whatsapp: { type: 'tel', inputmode: 'tel', autocomplete: 'tel-national', enterkeyhint: 'next', placeholder: '(11) 91234-5678', maxlength: 16 },
    email: { type: 'email', inputmode: 'email', autocomplete: 'email', autocapitalize: 'off', spellcheck: false, enterkeyhint: 'next', placeholder: 'nome@gmail.com', maxlength: 160 },
    cidade: { type: 'text', autocomplete: 'address-level2', autocapitalize: 'words', enterkeyhint: 'next', placeholder: 'Ex.: Salto - SP', maxlength: 80 },
    texto: { type: 'text', enterkeyhint: 'next', maxlength: 300 },
    numero: { type: 'text', inputmode: 'decimal', enterkeyhint: 'next', maxlength: 30 },
    data: { type: 'date' }
  }
  const base = porTipo[props.campo.tipo] ?? { type: 'text' }
  return props.campo.placeholder ? { ...base, placeholder: props.campo.placeholder } : base
})

function digitar(evento: Event) {
  const alvo = evento.target as HTMLInputElement | HTMLTextAreaElement
  let valor = alvo.value
  if (props.campo.tipo === 'whatsapp') {
    valor = formatarTelefone(valor)
    // Reescreve na hora: sem isso, uma letra digitada ficaria na tela.
    if (valor !== alvo.value) alvo.value = valor
  }
  emit('update:modelValue', valor)
}

function alternar(opcao: string, marcado: boolean) {
  const outras = marcadas.value.filter(o => o !== opcao)
  const lista = marcado ? [...outras, opcao] : outras
  // Mantém a ordem das opções.
  emit('update:modelValue', (props.campo.opcoes ?? []).filter(o => lista.includes(o)))
}

function escolher(valor: unknown, evento: Event) {
  if (props.campo.tipo === 'multipla') alternar(String(valor), (evento.target as HTMLInputElement).checked)
  else emit('update:modelValue', valor)
}

// ---- Classes (normal x grande) ----------------------------------------------------
const classeRotulo = computed(() => {
  if (!props.grande) return 'mb-2 block text-[17px] font-medium leading-snug text-slate-900'
  return props.compacto
    ? 'mb-2 block text-[21px] font-normal leading-tight tracking-tight text-slate-950'
    : 'mb-3 block text-[24px] font-normal leading-tight tracking-tight text-slate-950 sm:text-[30px]'
})
const classeAjuda = computed(() => (props.grande
  ? ['-mt-1 mb-5 leading-snug text-slate-600', props.compacto ? 'text-[15px]' : 'text-[17px]']
  : '-mt-1 mb-2.5 text-[15px] leading-snug text-slate-600'))

const classeCaixa = computed(() => [
  'block w-full border bg-white text-slate-950 shadow-[0_1px_2px_rgb(15_23_42/0.05)] transition-[border-color,box-shadow] placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-4',
  props.grande
    ? (props.compacto ? 'rounded-xl px-4 text-[18px]' : 'rounded-2xl px-5 text-[20px]')
    : 'rounded-xl px-4 text-[17px]',
  props.erro
    ? 'border-red-600 focus-visible:ring-red-500/20'
    : 'border-slate-300 hover:border-slate-400 focus-visible:border-[color:var(--cor-forte)] focus-visible:ring-[color:var(--cor-suave)]'
])
const alturaCaixa = computed(() => (props.grande && !props.compacto ? 'h-16' : 'h-14'))

function classeOpcao(marcada: boolean) {
  const base = props.grande
    ? ['flex cursor-pointer items-center gap-3 border px-4 py-3 text-slate-900 transition-[background-color,border-color,box-shadow,transform] has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-[color:var(--cor-suave)] motion-safe:active:scale-[0.99]',
        props.compacto ? 'min-h-[3.25rem] rounded-xl text-[16px]' : 'min-h-[3.75rem] rounded-2xl text-[18px]']
    : 'flex min-h-[3.25rem] cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-[17px] text-slate-900 transition-colors has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-[color:var(--cor-suave)]'
  const estado = marcada
    ? 'border-[color:var(--cor-forte)] bg-[color:var(--cor-fundo)] ring-1 ring-inset ring-[color:var(--cor-forte)]'
    : props.erro ? 'border-red-400 bg-white hover:border-red-500' : 'border-slate-300 bg-white/90 hover:border-slate-400 hover:bg-white'
  return [base, estado]
}
</script>

<template>
  <div :id="`${id}-bloco`" class="scroll-mt-24">
    <!-- Escolhas: grupo com legenda (leitor de tela lê a pergunta) -->
    <fieldset v-if="ehGrupo" class="min-w-0" :aria-describedby="descritores">
      <legend :class="classeRotulo">
        {{ campo.rotulo }}
        <span v-if="campo.obrigatorio" class="text-red-600" aria-hidden="true">*</span>
        <span v-if="campo.obrigatorio" class="sr-only">(obrigatório)</span>
      </legend>
      <p v-if="campo.ajuda" :id="idAjuda" :class="classeAjuda">{{ campo.ajuda }}</p>

      <!-- Escolha única, várias escolhas e sim/não -->
      <div v-if="ehOpcoes" class="grid gap-2.5" :class="{ 'grid-cols-2': campo.tipo === 'sim_nao' }">
        <p v-if="campo.tipo === 'multipla'" class="-mt-1 mb-0.5 text-sm text-slate-500">Pode marcar mais de uma.</p>
        <label
          v-for="item in itensOpcao"
          :key="item.chave"
          :class="[classeOpcao(item.marcado), campo.tipo === 'sim_nao' && !grande ? 'justify-center' : '']"
        >
          <input
            :type="campo.tipo === 'multipla' ? 'checkbox' : 'radio'"
            :name="id"
            :checked="item.marcado"
            :data-tecla="item.tecla"
            :class="grande ? 'sr-only' : 'h-5 w-5 shrink-0 cursor-pointer rounded accent-[var(--cor-forte)] focus-visible:outline-none'"
            @change="escolher(item.valor, $event)"
          >
          <span
            v-if="grande"
            class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-[13px] font-medium transition-colors"
            :class="item.marcado ? 'border-transparent bg-[color:var(--cor-forte)] text-white' : 'border-slate-300 bg-white text-slate-600'"
            aria-hidden="true"
          >{{ item.tecla }}</span>
          <span class="min-w-0 flex-1 leading-snug" :class="{ 'flex-none': campo.tipo === 'sim_nao' && !grande }">{{ item.rotulo }}</span>
          <i
            v-if="grande"
            class="fa-solid fa-check shrink-0 text-[15px] text-[color:var(--cor-forte)] transition-opacity"
            :class="item.marcado ? 'opacity-100' : 'opacity-0'"
            aria-hidden="true"
          />
        </label>
      </div>

      <!-- Escala (nota) -->
      <div v-else>
        <!-- Até 6 notas numa linha; mais que isso, 6 por linha no celular e todas juntas na tela maior. -->
        <div
          class="grid gap-2"
          :class="notas.length > 6
            ? (compacto ? 'grid-cols-6' : 'grid-cols-6 sm:[grid-template-columns:repeat(var(--notas),minmax(0,1fr))]')
            : '[grid-template-columns:repeat(var(--notas),minmax(0,1fr))]'"
          :style="{ '--notas': notas.length }"
        >
          <label v-for="n in notas" :key="n" class="relative">
            <input
              type="radio"
              :name="id"
              :value="n"
              :checked="modelValue === n"
              class="peer sr-only"
              @change="emit('update:modelValue', n)"
            >
            <span
              class="flex cursor-pointer select-none items-center justify-center border tabular-nums transition-colors peer-focus-visible:ring-4 peer-focus-visible:ring-[color:var(--cor-suave)]"
              :class="[
                grande && !compacto ? 'h-14 rounded-2xl text-[19px]' : 'h-12 rounded-xl text-[17px]',
                modelValue === n
                  ? 'border-[color:var(--cor-forte)] bg-[color:var(--cor-forte)] text-white'
                  : erro ? 'border-red-400 bg-white text-slate-900 hover:border-red-500' : 'border-slate-300 bg-white/90 text-slate-900 hover:border-slate-400 hover:bg-white'
              ]"
            >{{ n }}</span>
          </label>
        </div>
        <div v-if="campo.rotuloMin || campo.rotuloMax" class="mt-2 flex justify-between gap-4 text-sm text-slate-600">
          <span>{{ notas[0] }} = {{ campo.rotuloMin || 'menos' }}</span>
          <span class="text-right">{{ notas[notas.length - 1] }} = {{ campo.rotuloMax || 'mais' }}</span>
        </div>
      </div>
    </fieldset>

    <!-- Texto, lista e data -->
    <template v-else>
      <label :for="id" :class="classeRotulo">
        {{ campo.rotulo }}
        <span v-if="campo.obrigatorio" class="text-red-600" aria-hidden="true">*</span>
        <span v-if="campo.obrigatorio" class="sr-only">(obrigatório)</span>
      </label>
      <p v-if="campo.ajuda" :id="idAjuda" :class="classeAjuda">{{ campo.ajuda }}</p>

      <textarea
        v-if="campo.tipo === 'texto_longo'"
        :id="id"
        :value="texto"
        rows="4"
        maxlength="3000"
        :placeholder="campo.placeholder || (grande ? 'Escreva aqui...' : undefined)"
        :required="campo.obrigatorio"
        :aria-invalid="erro ? true : undefined"
        :aria-describedby="descritores"
        class="min-h-[7.5rem] resize-y py-3 leading-relaxed"
        :class="classeCaixa"
        @input="digitar"
      />

      <div v-else-if="campo.tipo === 'lista'" class="relative">
        <select
          :id="id"
          :value="texto"
          :required="campo.obrigatorio"
          :aria-invalid="erro ? true : undefined"
          :aria-describedby="descritores"
          class="cursor-pointer appearance-none pr-11"
          :class="[classeCaixa, alturaCaixa, texto ? '' : '!text-slate-500']"
          @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
        >
          <option value="" disabled>{{ campo.placeholder || 'Toque para escolher' }}</option>
          <option v-for="(opcao, i) in campo.opcoes ?? []" :key="`${i}-${opcao}`" :value="opcao" class="text-slate-950">{{ opcao }}</option>
        </select>
        <i class="fa-solid fa-chevron-down pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-slate-600" aria-hidden="true" />
      </div>

      <!-- Cidade: busca com a lista da região e opção de escrever livre -->
      <FormularioCampoCidade
        v-else-if="campo.tipo === 'cidade'"
        :id-campo="id"
        :model-value="texto"
        :placeholder="campo.placeholder"
        :opcoes="campo.opcoes"
        :obrigatorio="campo.obrigatorio"
        :erro="erro"
        :descritores="descritores"
        :classe-caixa="classeCaixa"
        :altura-caixa="alturaCaixa"
        :compacto="compacto || !grande"
        @update:model-value="emit('update:modelValue', $event)"
      />

      <input
        v-else
        :id="id"
        :value="texto"
        v-bind="atributos"
        :required="campo.obrigatorio"
        :aria-invalid="erro ? true : undefined"
        :aria-describedby="descritores"
        :class="[classeCaixa, alturaCaixa]"
        @input="digitar"
      >
    </template>

    <p v-if="erro" :id="idErro" class="mt-2 flex items-start gap-1.5 text-[15px] leading-snug text-red-700">
      <i class="fa-solid fa-circle-exclamation mt-[3px] shrink-0 text-sm" aria-hidden="true" />
      <span>{{ erro }}</span>
    </p>
  </div>
</template>

<style scoped>
/* Autopreenchimento do navegador sem fundo amarelo. */
input:-webkit-autofill,
input:-webkit-autofill:hover,
input:-webkit-autofill:focus {
  -webkit-box-shadow: 0 0 0 1000px #fff inset !important;
}
</style>
