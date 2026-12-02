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
  formatar: undefined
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
    <label v-if="props.label" :for="idCampo" class="mb-1.5 block text-sm text-muted-foreground">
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
        :aria-invalid="props.erro ? true : undefined"
        :aria-describedby="props.erro ? idErro : undefined"
        class="campo h-11 w-full rounded-lg border bg-secondary px-3 text-sm text-foreground transition-colors placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50"
        :class="[
          props.erro ? 'border-destructive focus-visible:ring-destructive/50' : 'border-border focus-visible:ring-primary/50',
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

    <p v-if="props.erro" :id="idErro" class="mt-1.5 text-xs text-red-400">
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
</style>
