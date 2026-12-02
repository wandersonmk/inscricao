<script setup lang="ts">
import type { ErrosRascunho, Rascunho } from './EditorTextos.vue'

// Tela depois de enviar (<PainelFormulariosEditorFinal v-model="rascunho"
// :erros />): título e texto, botão do WhatsApp e para onde levar a pessoa.
withDefaults(defineProps<{ erros?: ErrosRascunho }>(), { erros: () => ({}) })
const rascunho = defineModel<Rascunho>({ required: true })
const idTexto = useId()
</script>

<template>
  <div class="space-y-4">
    <AppInput v-model="rascunho.aparencia.sucessoTitulo" label="Título da tela final" :placeholder="APARENCIA_PADRAO.sucessoTitulo" :maxlength="120" />
    <div>
      <label :for="idTexto" class="mb-1.5 block text-sm text-muted-foreground">Texto da tela final</label>
      <textarea
        :id="idTexto"
        v-model="rascunho.aparencia.sucessoTexto"
        rows="2"
        maxlength="400"
        :placeholder="APARENCIA_PADRAO.sucessoTexto"
        class="w-full resize-y rounded-lg border border-border bg-secondary px-3 py-2.5 text-sm leading-relaxed placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
      />
    </div>
    <div class="grid gap-3 sm:grid-cols-2">
      <AppInput
        v-model="rascunho.aparencia.whatsapp"
        label="WhatsApp do botão (opcional)"
        placeholder="(11) 91234-5678"
        inputmode="tel"
        :formatar="formatarTelefone"
        :erro="erros.whatsapp"
      />
      <AppInput
        v-model="rascunho.aparencia.redirecionar"
        label="Levar para (opcional)"
        placeholder="https://..."
        type="url"
        inputmode="url"
        :maxlength="300"
        :erro="erros.redirecionar"
      />
    </div>
    <p class="text-xs text-muted-foreground">Com WhatsApp, aparece o botão "Falar no WhatsApp". Com endereço, a pessoa é levada para ele alguns segundos depois de enviar.</p>
  </div>
</template>
