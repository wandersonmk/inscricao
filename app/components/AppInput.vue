<script setup lang="ts">
const props = withDefaults(defineProps<{
  modelValue?: string
  label?: string
  type?: string
  placeholder?: string
  /** Mensagem de erro do campo. Com texto, a borda fica vermelha. */
  erro?: string
  disabled?: boolean
  autocomplete?: string
  inputmode?: 'text' | 'email' | 'tel' | 'numeric' | 'decimal' | 'search' | 'url' | 'none'
  name?: string
  id?: string
  /** Máscara aplicada enquanto digita (ex.: formatarTelefone). */
  formatar?: (valor: string) => string
  /** lg: campo grande das etapas da inscrição. */
  tamanho?: 'md' | 'lg'
  /** Texto da tecla Enter no teclado do celular. */
  enterkeyhint?: 'next' | 'done' | 'go' | 'send' | 'enter'
  maxlength?: number
  /** Esconde o rótulo da tela (continua para leitor de tela), quando a pergunta já está no título. */
  ocultarRotulo?: boolean
  /** Campo do site público (sempre claro): fundo branco, borda e foco de checkout. */
  site?: boolean
}>(), {
  modelValue: '',
  label: undefined,
  type: 'text',
  placeholder: '',
  erro: undefined,
  disabled: false,
  autocomplete: 'off',
  inputmode: undefined,
  name: undefined,
  id: undefined,
  formatar: undefined,
  tamanho: 'md',
  enterkeyhint: undefined,
  maxlength: undefined,
  ocultarRotulo: false,
  site: false
})

const classesAparencia = computed(() => {
  if (props.site) {
    return props.erro
      ? 'campo-site bg-white border-red-400 shadow-[0_1px_2px_rgb(15_23_42/0.05)] placeholder:text-slate-400 focus-visible:border-red-500 focus-visible:ring-4 focus-visible:ring-red-500/15'
      : 'campo-site bg-white border-slate-300 shadow-[0_1px_2px_rgb(15_23_42/0.05)] placeholder:text-slate-400 hover:border-slate-400 focus-visible:border-violet-500 focus-visible:ring-4 focus-visible:ring-violet-500/15'
  }
  return props.erro
    ? 'bg-secondary placeholder:text-muted-foreground/60 border-destructive focus-visible:ring-2 focus-visible:ring-destructive/50'
    : 'bg-secondary placeholder:text-muted-foreground/60 border-border focus-visible:ring-2 focus-visible:ring-primary/50'
})

const emit = defineEmits<{ 'update:modelValue': [valor: string] }>()

const idGerado = useId()
const idCampo = computed(() => props.id || idGerado)
const idErro = computed(() => `${idCampo.value}-erro`)

const mostrarSenha = ref(false)
const ehSenha = computed(() => props.type === 'password')
const tipo = computed(() => (ehSenha.value && mostrarSenha.value ? 'text' : props.type))

function aoDigitar(evento: Event) {
  const campo = evento.target as HTMLInputElement
  const valor = props.formatar ? props.formatar(campo.value) : campo.value
  // Reescreve o campo na hora; sem isso uma letra digitada no telefone ficaria
  // na tela, porque o valor formatado não muda e o Vue não redesenha.
  if (valor !== campo.value) campo.value = valor
  emit('update:modelValue', valor)
}
</script>

<template>
  <div>
    <label
      v-if="props.label"
      :for="idCampo"
      :class="props.ocultarRotulo ? 'sr-only' : ['mb-1.5 block text-sm', props.site ? 'text-slate-700' : 'text-muted-foreground']"
    >
      {{ props.label }}
    </label>

    <div class="relative">
      <input
        :id="idCampo"
        :name="props.name"
        :type="tipo"
        :value="props.modelValue"
        :placeholder="props.placeholder"
        :disabled="props.disabled"
        :autocomplete="props.autocomplete"
        :inputmode="props.inputmode"
        :enterkeyhint="props.enterkeyhint"
        :maxlength="props.maxlength"
        :aria-invalid="props.erro ? true : undefined"
        :aria-describedby="props.erro ? idErro : undefined"
        class="campo w-full border text-foreground transition-[border-color,box-shadow] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        :class="[
          props.tamanho === 'lg' ? 'h-14 rounded-xl px-4 text-lg' : (props.site ? 'h-11 rounded-lg px-3 text-[15px]' : 'h-11 rounded-lg px-3 text-sm'),
          classesAparencia,
          { 'pr-10': ehSenha }
        ]"
        @input="aoDigitar"
      >

      <button
        v-if="ehSenha"
        type="button"
        class="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground transition-colors hover:text-foreground"
        :aria-label="mostrarSenha ? 'Esconder senha' : 'Mostrar senha'"
        :disabled="props.disabled"
        @click="mostrarSenha = !mostrarSenha"
      >
        <i class="fa-regular" :class="mostrarSenha ? 'fa-eye-slash' : 'fa-eye'" aria-hidden="true" />
      </button>
    </div>

    <p v-if="props.erro" :id="idErro" class="mt-1.5 text-xs text-red-600 dark:text-red-400">
      {{ props.erro }}
    </p>
  </div>
</template>

<style scoped>
/* Autopreenchimento do navegador sem fundo branco (mesmo ajuste do Agzap). */
.campo:-webkit-autofill,
.campo:-webkit-autofill:hover,
.campo:-webkit-autofill:focus {
  -webkit-box-shadow: 0 0 0 1000px hsl(var(--secondary)) inset !important;
  -webkit-text-fill-color: hsl(var(--foreground)) !important;
}
.campo-site:-webkit-autofill,
.campo-site:-webkit-autofill:hover,
.campo-site:-webkit-autofill:focus {
  -webkit-box-shadow: 0 0 0 1000px #fff inset !important;
}
</style>
