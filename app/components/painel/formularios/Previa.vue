<script setup lang="ts">
// Prévia do formulário no painel (<PainelFormulariosPrevia :formulario />),
// sempre clara, como a pessoa vê:
//   - "Como a pessoa vê": uma pergunta por vez, no fundo na cor escolhida;
//   - "Todas as perguntas": a lista inteira, para revisar de uma vez;
//   - "Tela final": o que aparece depois de enviar.
// Dá para preencher e testar o envio: só confere as respostas e mostra a tela
// final (nada vai para o banco).
type Dados = Pick<FormularioPublico, 'titulo' | 'descricao' | 'campos' | 'aparencia'>

const props = withDefaults(defineProps<{
  formulario: Dados
  /** Rola por dentro (editor, ao lado dos campos). */
  rolagem?: boolean
  /** Altura máxima quando rola por dentro. */
  classeRolagem?: string
}>(), { rolagem: false, classeRolagem: 'max-h-[calc(100dvh-13rem)]' })

type Modo = 'pessoa' | 'todas' | 'final'
const MODOS: { valor: Modo, rotulo: string, dica: string, icone: string }[] = [
  { valor: 'pessoa', rotulo: 'Uma por vez', dica: 'Como a pessoa vê: uma pergunta por vez', icone: 'fa-mobile-screen' },
  { valor: 'todas', rotulo: 'Todas', dica: 'Todas as perguntas de uma vez, para revisar', icone: 'fa-list' },
  { valor: 'final', rotulo: 'Tela final', dica: 'O que aparece depois de enviar', icone: 'fa-circle-check' }
]

const modo = ref<Modo>('pessoa')
const respostas = ref<Record<string, unknown>>({})
const enviado = ref(false)
const erros = ref<Record<string, string>>({})
const erroGeral = ref('')
const visual = ref<{ focarPrimeiroErro: () => void } | null>(null)
const etapas = ref<{ reiniciar: () => void } | null>(null)
const prefixo = `previa-${useId().replace(/[^\w-]/g, '')}`

// Campo removido: a resposta de teste dele sai.
watch(() => props.formulario.campos, (campos) => {
  const validos = new Set(campos.map(c => c.id))
  respostas.value = Object.fromEntries(Object.entries(respostas.value).filter(([id]) => validos.has(id)))
  erros.value = {}
  erroGeral.value = ''
}, { deep: true })

/** "Todas as perguntas": confere e, se estiver tudo certo, mostra a tela final. */
async function testarLista() {
  const encontrados = errosDoFormulario(props.formulario.campos, respostas.value)
  erros.value = encontrados
  const n = Object.keys(encontrados).length
  erroGeral.value = n ? (n === 1 ? 'Confira o campo marcado em vermelho.' : `Confira os ${n} campos marcados em vermelho.`) : ''
  if (n) {
    await nextTick()
    visual.value?.focarPrimeiroErro()
    return
  }
  modo.value = 'final'
}

function recomecar() {
  respostas.value = {}
  erros.value = {}
  erroGeral.value = ''
  enviado.value = false
  etapas.value?.reiniciar()
  if (modo.value === 'final') modo.value = 'pessoa'
}
</script>

<template>
  <div class="overflow-hidden rounded-2xl border border-border bg-card">
    <!-- Barra da prévia -->
    <div class="flex items-center justify-between gap-2 border-b border-border px-2.5 py-2">
      <div class="flex min-w-0 rounded-lg bg-muted p-0.5 text-xs" role="group" aria-label="O que ver na prévia">
        <button
          v-for="m in MODOS"
          :key="m.valor"
          type="button"
          class="inline-flex h-7 min-w-0 items-center gap-1.5 rounded-md px-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          :class="modo === m.valor ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
          :aria-pressed="modo === m.valor"
          :title="m.dica"
          @click="modo = m.valor"
        >
          <i class="fa-solid text-[10px]" :class="m.icone" aria-hidden="true" />
          <span class="truncate">{{ m.rotulo }}</span>
        </button>
      </div>
      <button
        type="button"
        class="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
        title="Limpar as respostas de teste e voltar ao começo"
        @click="recomecar"
      >
        <i class="fa-solid fa-rotate-left text-[10px]" aria-hidden="true" />
        Recomeçar
      </button>
    </div>

    <!-- Página (sempre clara, como a pessoa vê) -->
    <div
      class="font-marca text-slate-900"
      :class="rolagem ? [classeRolagem, 'overflow-y-auto overscroll-contain'] : ''"
    >
      <FormularioPalco :cor="formulario.aparencia.cor" :cor2="formulario.aparencia.cor2" contido>
        <FormularioEtapas
          v-if="modo === 'pessoa'"
          ref="etapas"
          v-model:respostas="respostas"
          :formulario="formulario"
          :enviado="enviado"
          :prefixo="prefixo"
          previa
          compacto
          tag-titulo="h2"
          @enviar="enviado = true"
        />

        <div v-else-if="modo === 'todas'" class="cartao-site px-4 py-6 sm:px-6">
          <p v-if="!formulario.campos.length" class="mb-6 rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
            Nenhuma pergunta ainda. Adicione perguntas ao lado.
          </p>
          <FormularioVisual
            ref="visual"
            v-model:respostas="respostas"
            :formulario="formulario"
            :erros="erros"
            :erro-geral="erroGeral"
            :prefixo="`${prefixo}-lista`"
            tag-titulo="h2"
            @enviar="testarLista"
          />
        </div>

        <FormularioEtapas
          v-else
          v-model:respostas="respostas"
          :formulario="formulario"
          enviado
          :prefixo="`${prefixo}-final`"
          previa
          compacto
          tag-titulo="h2"
        />

        <template #rodape>
          Prévia: as respostas daqui não são enviadas.
        </template>
      </FormularioPalco>
    </div>
  </div>
</template>
