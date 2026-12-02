<script setup lang="ts">
export interface OpcaoSelect {
  valor: string
  rotulo: string
}

const props = withDefaults(defineProps<{
  modelValue?: string
  label?: string
  opcoes: OpcaoSelect[]
  /** Texto da primeira opção, vazia (ex.: "Escolha um curso"). */
  placeholder?: string
  /** Deixa escolher de novo a opção vazia (filtros do tipo "Todos"). */
  permitirVazio?: boolean
  erro?: string
  disabled?: boolean
  autocomplete?: string
  name?: string
  id?: string
}>(), {
  modelValue: '',
  label: undefined,
  placeholder: 'Selecione',
  permitirVazio: false,
  erro: undefined,
  disabled: false,
  autocomplete: undefined,
  name: undefined,
  id: undefined
})

const emit = defineEmits<{ 'update:modelValue': [valor: string] }>()

const idGerado = useId()
const idCampo = computed(() => props.id || idGerado)
const idErro = computed(() => `${idCampo.value}-erro`)
</script>

<template>
  <div>
    <label v-if="props.label" :for="idCampo" class="mb-1.5 block text-sm text-muted-foreground">
      {{ props.label }}
    </label>

    <div class="relative">
      <select
        :id="idCampo"
        :name="props.name"
        :value="props.modelValue"
        :disabled="props.disabled"
        :autocomplete="props.autocomplete"
        :aria-invalid="props.erro ? true : undefined"
        :aria-describedby="props.erro ? idErro : undefined"
        class="h-11 w-full cursor-pointer appearance-none rounded-lg border bg-secondary pl-3 pr-10 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50"
        :class="[
          props.erro ? 'border-destructive focus-visible:ring-destructive/50' : 'border-border focus-visible:ring-primary/50',
          props.modelValue || props.permitirVazio ? 'text-foreground' : 'text-muted-foreground/70'
        ]"
        @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
      >
        <option value="" :disabled="!props.permitirVazio">{{ props.placeholder }}</option>
        <option v-for="opcao in props.opcoes" :key="opcao.valor" :value="opcao.valor" class="text-foreground">
          {{ opcao.rotulo }}
        </option>
      </select>
      <i class="fa-solid fa-chevron-down pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground" aria-hidden="true" />
    </div>

    <p v-if="props.erro" :id="idErro" class="mt-1.5 text-xs text-red-400">
      {{ props.erro }}
    </p>
  </div>
</template>
