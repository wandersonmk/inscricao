<script setup lang="ts">
import type { ErrosRascunho, Rascunho } from './EditorTextos.vue'

// Cores e texto do botão de envio (<PainelFormulariosEditorAparencia
// v-model="rascunho" :erros />).
// Cor: uma só ou degradê (1ª cor → 2ª cor), cada uma da paleta ou qualquer
// outra; há combinações prontas. A amostra mostra o botão como vai ficar.
// O botão tem sugestões e aceita texto livre; aparece na última pergunta
// (nas outras o botão é "Continuar").
withDefaults(defineProps<{ erros?: ErrosRascunho }>(), { erros: () => ({}) })
const rascunho = defineModel<Rascunho>({ required: true })

const SUGESTOES_BOTAO = [
  'Quero me inscrever',
  'Me inscrever agora',
  'Quero saber mais',
  'Quero receber os detalhes',
  'Garantir minha vaga',
  'Falar com a equipe',
  'Enviar'
]

const degrade = computed(() => !!rascunho.value.aparencia.cor2)

function usarDegrade(sim: boolean) {
  const a = rascunho.value.aparencia
  if (!sim) {
    a.cor2 = ''
    return
  }
  // Começa com uma 2ª cor que combina com a 1ª.
  const pronta = DEGRADES_FORMULARIO.find(d => d.cor === a.cor)
  a.cor2 = pronta?.cor2 ?? (a.cor === '#db2777' ? '#7c3aed' : '#db2777')
}

function aplicar(d: { cor: string, cor2: string }) {
  rascunho.value.aparencia.cor = d.cor
  rascunho.value.aparencia.cor2 = d.cor2
}

function trocarOrdem() {
  const a = rascunho.value.aparencia
  if (!a.cor2) return
  const primeira = a.cor
  a.cor = a.cor2
  a.cor2 = primeira
}
</script>

<template>
  <div class="space-y-5">
    <!-- Uma cor ou degradê -->
    <div>
      <p class="mb-2 text-sm text-muted-foreground">Cor do formulário</p>
      <div class="inline-flex rounded-lg bg-muted p-0.5 text-sm" role="group" aria-label="Tipo de cor">
        <button
          type="button"
          class="inline-flex h-8 items-center gap-2 rounded-md px-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          :class="!degrade ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
          :aria-pressed="!degrade"
          @click="usarDegrade(false)"
        >
          <span class="h-3.5 w-3.5 rounded-full" :style="{ backgroundColor: rascunho.aparencia.cor }" aria-hidden="true" />
          Uma cor
        </button>
        <button
          type="button"
          class="inline-flex h-8 items-center gap-2 rounded-md px-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          :class="degrade ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
          :aria-pressed="degrade"
          @click="usarDegrade(true)"
        >
          <span class="h-3.5 w-3.5 rounded-full bg-gradient-to-br from-violet-600 to-pink-600" aria-hidden="true" />
          Degradê (duas cores)
        </button>
      </div>
    </div>

    <!-- Combinações prontas -->
    <div v-if="degrade">
      <p class="mb-2 text-xs text-muted-foreground">Combinações prontas</p>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="d in DEGRADES_FORMULARIO"
          :key="d.nome"
          type="button"
          class="inline-flex h-9 items-center gap-2 rounded-full border px-1.5 pr-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          :class="rascunho.aparencia.cor === d.cor && rascunho.aparencia.cor2 === d.cor2 ? 'border-violet-500 bg-violet-500/10 text-foreground' : 'border-border text-muted-foreground hover:border-violet-500/40 hover:text-foreground'"
          @click="aplicar(d)"
        >
          <span class="h-6 w-6 rounded-full" :style="{ background: `linear-gradient(120deg, ${d.cor}, ${d.cor2})` }" aria-hidden="true" />
          {{ d.nome }}
        </button>
      </div>
    </div>

    <PainelFormulariosSeletorCor v-model="rascunho.aparencia.cor" :rotulo="degrade ? '1ª cor (começo do degradê)' : 'Cor'" />
    <div v-if="degrade" class="space-y-2">
      <PainelFormulariosSeletorCor v-model="rascunho.aparencia.cor2" rotulo="2ª cor (fim do degradê)" />
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md px-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
        @click="trocarOrdem"
      >
        <i class="fa-solid fa-right-left text-[10px]" aria-hidden="true" />
        Inverter as cores
      </button>
    </div>

    <!-- Amostra: o botão e a barra como a pessoa vê (cores já ajustadas para ler bem) -->
    <FormularioMoldura :cor="rascunho.aparencia.cor" :cor2="rascunho.aparencia.cor2 || null" class="rounded-xl border border-border bg-white p-3.5">
      <p class="mb-2.5 text-xs text-slate-500">Amostra</p>
      <div class="h-1.5 w-full overflow-hidden rounded-full bg-slate-900/[0.06]">
        <div class="h-full w-2/3 rounded-full bg-[color:var(--cor-forte)] bg-[image:var(--degrade)]" />
      </div>
      <div class="mt-3 flex h-11 items-center justify-center gap-2 rounded-xl bg-[color:var(--cor-forte)] bg-[image:var(--degrade)] px-4 text-[15px] text-white shadow-[0_10px_24px_-12px_var(--cor)]">
        {{ rascunho.aparencia.botao.trim() || APARENCIA_PADRAO.botao }}
        <i class="fa-solid fa-paper-plane text-[13px]" aria-hidden="true" />
      </div>
      <p class="mt-2.5 text-xs text-slate-500">O fundo da página usa tons dessas cores. Cores claras ficam um pouco mais escuras no botão, para o texto branco ler bem.</p>
    </FormularioMoldura>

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
