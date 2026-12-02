<script setup lang="ts">
// Campo de texto da inscrição (<InscricaoCampo v-model label erro />), no
// padrão de checkout: letra de 16px (o iPhone não dá zoom), borda bem
// visível e o erro logo abaixo, com ícone. Só no site público; o painel
// segue com o AppInput.
const props = withDefaults(defineProps<{
  modelValue?: string
  label: string
  /** Esconde o rótulo da tela (continua para leitor de tela), quando a pergunta já está no título. */
  ocultarRotulo?: boolean
  name?: string
  type?: string
  placeholder?: string
  autocomplete?: string
  inputmode?: 'text' | 'email' | 'tel' | 'numeric' | 'decimal' | 'search' | 'url' | 'none'
  enterkeyhint?: 'next' | 'done' | 'go' | 'send' | 'enter'
  autocapitalize?: 'off' | 'none' | 'on' | 'sentences' | 'words' | 'characters'
  maxlength?: number
  /** Máscara aplicada enquanto digita (ex.: formatarCpf). */
  formatar?: (valor: string) => string
  /** Mensagem de erro. Com texto, a borda fica vermelha e o aviso aparece embaixo. */
  erro?: string
  /** grande (48px): a resposta da pergunta da etapa; normal (44px): campos do endereço. */
  tamanho?: 'grande' | 'normal'
  /** Mostra um "procurando..." dentro do campo (busca do CEP). */
  carregando?: boolean
}>(), {
  modelValue: '',
  ocultarRotulo: false,
  name: undefined,
  type: 'text',
  placeholder: '',
  autocomplete: 'off',
  inputmode: undefined,
  enterkeyhint: undefined,
  autocapitalize: undefined,
  maxlength: undefined,
  formatar: undefined,
  erro: undefined,
  tamanho: 'normal',
  carregando: false
})

const emit = defineEmits<{ 'update:modelValue': [valor: string] }>()

const idCampo = useId()
const idErro = `${idCampo}-erro`

function aoDigitar(evento: Event) {
  const campo = evento.target as HTMLInputElement
  const valor = props.formatar ? props.formatar(campo.value) : campo.value
  // Reescreve na hora: sem isso, uma letra digitada no CPF ficaria na tela.
  if (valor !== campo.value) campo.value = valor
  emit('update:modelValue', valor)
}
</script>

<template>
  <div>
    <label :for="idCampo" :class="props.ocultarRotulo ? 'sr-only' : 'mb-1.5 block text-sm text-slate-700'">
      {{ props.label }}
    </label>

    <div class="relative">
      <input
        :id="idCampo"
        :name="props.name"
        :type="props.type"
        :value="props.modelValue"
        :placeholder="props.placeholder"
        :autocomplete="props.autocomplete"
        :inputmode="props.inputmode"
        :enterkeyhint="props.enterkeyhint"
        :autocapitalize="props.autocapitalize"
        :maxlength="props.maxlength"
        :aria-invalid="props.erro ? true : undefined"
        :aria-describedby="props.erro ? idErro : undefined"
        class="campo block w-full rounded-lg border bg-white px-3.5 text-base text-slate-950 shadow-[0_1px_2px_rgb(15_23_42/0.05)] transition-[border-color,box-shadow] placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-4"
        :class="[
          props.tamanho === 'grande' ? 'h-12' : 'h-11',
          props.erro
            ? 'border-red-600 focus-visible:border-red-600 focus-visible:ring-red-500/15'
            : 'border-slate-400 hover:border-slate-500 focus-visible:border-violet-600 focus-visible:ring-violet-500/15',
          { 'pr-10': props.carregando }
        ]"
        @input="aoDigitar"
      >
      <span v-if="props.carregando" class="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-sm text-violet-600" aria-hidden="true">
        <i class="fa-solid fa-circle-notch fa-spin" />
      </span>
    </div>

    <p v-if="props.erro" :id="idErro" class="mt-1.5 flex items-start gap-1.5 text-sm leading-snug text-red-700">
      <i class="fa-solid fa-circle-exclamation mt-[3px] shrink-0 text-[13px]" aria-hidden="true" />
      <span>{{ props.erro }}</span>
    </p>
  </div>
</template>

<style scoped>
/* Autopreenchimento do navegador sem fundo amarelo. */
.campo:-webkit-autofill,
.campo:-webkit-autofill:hover,
.campo:-webkit-autofill:focus {
  -webkit-box-shadow: 0 0 0 1000px #fff inset !important;
}
</style>
