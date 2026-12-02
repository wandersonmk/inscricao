<script setup lang="ts">
// Uma cor do formulário (<PainelFormulariosSeletorCor v-model="cor" rotulo />):
// a paleta pronta, "Outra cor" (o seletor do sistema, qualquer cor) e o
// código da cor (#7c3aed) para colar uma cor exata.
const props = defineProps<{ rotulo: string }>()
const cor = defineModel<string>({ required: true })

const NOMES_CORES: Record<string, string> = {
  '#7c3aed': 'Violeta', '#4f46e5': 'Índigo', '#2563eb': 'Azul', '#0891b2': 'Ciano',
  '#059669': 'Verde', '#d97706': 'Âmbar', '#e11d48': 'Rosa', '#0f172a': 'Grafite'
}

const nome = useId()
const personalizada = computed(() => !!cor.value && !CORES_FORMULARIO.includes(cor.value))

// Código da cor: só vale quando está completo (#rrggbb).
const codigo = ref(cor.value)
watch(cor, (v) => {
  if (v !== codigo.value) codigo.value = v
})
function digitarCodigo(valor: string) {
  let v = valor.trim().toLowerCase()
  if (v && !v.startsWith('#')) v = `#${v}`
  codigo.value = v
  if (/^#[0-9a-f]{6}$/.test(v)) cor.value = v
}
</script>

<template>
  <fieldset>
    <legend class="mb-2 text-sm text-muted-foreground">{{ props.rotulo }}</legend>
    <div class="flex flex-wrap items-center gap-2">
      <label
        v-for="c in CORES_FORMULARIO"
        :key="c"
        class="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full ring-offset-2 ring-offset-card transition-transform has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-500 motion-safe:hover:scale-110"
        :style="{ backgroundColor: c }"
        :title="NOMES_CORES[c] ?? c"
      >
        <input v-model="cor" type="radio" :name="nome" :value="c" class="sr-only" :aria-label="NOMES_CORES[c] ?? c">
        <i v-if="cor === c" class="fa-solid fa-check text-sm text-white" aria-hidden="true" />
      </label>

      <!-- Outra cor: abre o seletor de cores do sistema -->
      <label
        class="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full ring-offset-2 ring-offset-card transition-transform has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-500 motion-safe:hover:scale-110"
        :class="personalizada ? 'ring-2 ring-foreground/70' : ''"
        :style="{ background: personalizada ? cor : 'conic-gradient(from 90deg, #ef4444, #f59e0b, #84cc16, #06b6d4, #6366f1, #d946ef, #ef4444)' }"
        title="Outra cor"
      >
        <input v-model="cor" type="color" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label="Escolher outra cor">
        <i class="fa-solid text-sm text-white drop-shadow" :class="personalizada ? 'fa-check' : 'fa-plus'" aria-hidden="true" />
      </label>

      <label class="ml-1 flex h-9 items-center gap-2 rounded-lg border border-border bg-secondary pl-2 pr-1">
        <span class="h-5 w-5 shrink-0 rounded-md ring-1 ring-inset ring-black/10" :style="{ backgroundColor: cor }" aria-hidden="true" />
        <span class="sr-only">Código da cor</span>
        <input
          :value="codigo"
          type="text"
          maxlength="7"
          spellcheck="false"
          autocomplete="off"
          class="w-[5.5rem] bg-transparent font-mono text-sm uppercase focus-visible:outline-none"
          @input="digitarCodigo(($event.target as HTMLInputElement).value)"
          @blur="codigo = cor"
        >
      </label>
    </div>
  </fieldset>
</template>
