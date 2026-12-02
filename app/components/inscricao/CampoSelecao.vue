<script setup lang="ts">
// Lista de escolha da inscrição (<InscricaoCampoSelecao v-model label :opcoes />),
// no mesmo padrão do <InscricaoCampo>: UF do endereço e parcelas do cartão.
const props = withDefaults(defineProps<{
  modelValue?: string
  label: string
  opcoes: { valor: string, rotulo: string }[]
  /** Texto da primeira opção, vazia (ex.: "Escolha"). */
  placeholder?: string
  erro?: string
  name?: string
  autocomplete?: string
  /** grande: 48px (parcelas); normal: 44px, ao lado dos campos do endereço. */
  tamanho?: 'grande' | 'normal'
}>(), {
  modelValue: '',
  placeholder: 'Escolha',
  erro: undefined,
  name: undefined,
  autocomplete: undefined,
  tamanho: 'normal'
})

const emit = defineEmits<{ 'update:modelValue': [valor: string] }>()

const idCampo = useId()
const idErro = `${idCampo}-erro`
</script>

<template>
  <div>
    <label :for="idCampo" class="mb-1.5 block text-sm text-slate-700">{{ props.label }}</label>

    <div class="relative">
      <select
        :id="idCampo"
        :name="props.name"
        :value="props.modelValue"
        :autocomplete="props.autocomplete"
        :aria-invalid="props.erro ? true : undefined"
        :aria-describedby="props.erro ? idErro : undefined"
        class="block w-full cursor-pointer appearance-none rounded-lg border bg-white pl-3.5 pr-10 text-base shadow-[0_1px_2px_rgb(15_23_42/0.05)] transition-[border-color,box-shadow] focus-visible:outline-none focus-visible:ring-4"
        :class="[
          props.tamanho === 'grande' ? 'h-12' : 'h-11',
          props.modelValue ? 'text-slate-950' : 'text-slate-500',
          props.erro
            ? 'border-red-600 focus-visible:ring-red-500/15'
            : 'border-slate-400 hover:border-slate-500 focus-visible:border-violet-600 focus-visible:ring-violet-500/15'
        ]"
        @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
      >
        <option value="" disabled>{{ props.placeholder }}</option>
        <option v-for="opcao in props.opcoes" :key="opcao.valor" :value="opcao.valor" class="text-slate-950">
          {{ opcao.rotulo }}
        </option>
      </select>
      <i class="fa-solid fa-chevron-down pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-600" aria-hidden="true" />
    </div>

    <p v-if="props.erro" :id="idErro" class="mt-1.5 flex items-start gap-1.5 text-sm leading-snug text-red-700">
      <i class="fa-solid fa-circle-exclamation mt-[3px] shrink-0 text-[13px]" aria-hidden="true" />
      <span>{{ props.erro }}</span>
    </p>
  </div>
</template>
