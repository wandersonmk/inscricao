<script setup lang="ts">
import type { ErrosRascunho, Rascunho } from './EditorTextos.vue'

// Cor de destaque e texto do botão de envio (<PainelFormulariosEditorAparencia
// v-model="rascunho" :erros />). O botão tem sugestões e aceita texto livre;
// ele aparece na última pergunta (nas outras o botão é "Continuar").
withDefaults(defineProps<{ erros?: ErrosRascunho }>(), { erros: () => ({}) })
const rascunho = defineModel<Rascunho>({ required: true })

const NOMES_CORES: Record<string, string> = {
  '#7c3aed': 'Violeta', '#4f46e5': 'Índigo', '#2563eb': 'Azul', '#0891b2': 'Ciano',
  '#059669': 'Verde', '#d97706': 'Âmbar', '#e11d48': 'Rosa', '#0f172a': 'Grafite'
}
const SUGESTOES_BOTAO = [
  'Quero me inscrever',
  'Me inscrever agora',
  'Quero saber mais',
  'Quero receber os detalhes',
  'Garantir minha vaga',
  'Falar com a equipe',
  'Enviar'
]

const nomeCor = useId()
</script>

<template>
  <div class="space-y-4">
    <fieldset>
      <legend class="mb-2 text-sm text-muted-foreground">Cor</legend>
      <div class="flex flex-wrap gap-2">
        <label
          v-for="cor in CORES_FORMULARIO"
          :key="cor"
          class="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full ring-offset-2 ring-offset-card transition-transform has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-500 motion-safe:hover:scale-110"
          :style="{ backgroundColor: cor }"
          :title="NOMES_CORES[cor] ?? cor"
        >
          <input v-model="rascunho.aparencia.cor" type="radio" :name="nomeCor" :value="cor" class="sr-only" :aria-label="NOMES_CORES[cor] ?? cor">
          <i v-if="rascunho.aparencia.cor === cor" class="fa-solid fa-check text-sm text-white" aria-hidden="true" />
        </label>
      </div>
      <p class="mt-2 text-xs text-muted-foreground">
        {{ NOMES_CORES[rascunho.aparencia.cor] ?? rascunho.aparencia.cor }}. O fundo da página usa tons dessa cor; cores claras ficam um pouco mais escuras no botão, para ler bem.
      </p>
    </fieldset>

    <PainelFormulariosCampoComSugestoes
      v-model="rascunho.aparencia.botao"
      label="Texto do botão"
      :sugestoes="SUGESTOES_BOTAO"
      :placeholder="APARENCIA_PADRAO.botao"
      :max="40"
      :erro="erros.botao"
      ajuda="Aparece na última pergunta. Vazio: “Enviar”."
    />
  </div>
</template>
