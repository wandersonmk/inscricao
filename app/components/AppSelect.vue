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
  /** Campo do site público (sempre claro), igual ao AppInput com `site`. */
  site?: boolean
}>(), {
  modelValue: '',
  label: undefined,
  placeholder: 'Selecione',
  permitirVazio: false,
  erro: undefined,
  disabled: false,
  autocomplete: undefined,
  name: undefined,
  id: undefined,
  site: false
})

const classesAparencia = computed(() => {
  if (props.site) {
    return props.erro
      ? 'bg-white border-red-400 shadow-[0_1px_2px_rgb(15_23_42/0.05)] text-[15px] focus-visible:border-red-500 focus-visible:ring-4 focus-visible:ring-red-500/15'
      : 'bg-white border-slate-300 shadow-[0_1px_2px_rgb(15_23_42/0.05)] text-[15px] hover:border-slate-400 focus-visible:border-violet-500 focus-visible:ring-4 focus-visible:ring-violet-500/15'
  }
  return props.erro
    ? 'bg-secondary text-sm border-destructive focus-visible:ring-2 focus-visible:ring-destructive/50'
    : 'bg-secondary text-sm border-border focus-visible:ring-2 focus-visible:ring-primary/50'
})

const emit = defineEmits<{ 'update:modelValue': [valor: string] }>()

const idGerado = useId()
const idCampo = computed(() => props.id || idGerado)
const idErro = computed(() => `${idCampo.value}-erro`)
</script>

<template>
  <div>
    <label v-if="props.label" :for="idCampo" class="mb-1.5 block text-sm" :class="props.site ? 'text-slate-700' : 'text-muted-foreground'">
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
        class="h-11 w-full cursor-pointer appearance-none rounded-lg border pl-3 pr-10 transition-[border-color,box-shadow] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        :class="[
          classesAparencia,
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

    <p v-if="props.erro" :id="idErro" class="mt-1.5 text-xs text-red-600 dark:text-red-400">
      {{ props.erro }}
    </p>
  </div>
</template>
