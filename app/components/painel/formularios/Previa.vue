<script setup lang="ts">
// Prévia do formulário no painel (<PainelFormulariosPrevia :formulario />):
// igual à página pública (sempre clara), dá para preencher e testar o envio,
// que só confere os campos e mostra a tela final (nada vai para o banco).
type Dados = Pick<FormularioPublico, 'titulo' | 'descricao' | 'campos' | 'aparencia'>

const props = withDefaults(defineProps<{
  formulario: Dados
  /** Rola por dentro (editor, ao lado dos campos). */
  rolagem?: boolean
}>(), { rolagem: false })

const tela = ref<'formulario' | 'final'>('formulario')
const respostas = ref<Record<string, unknown>>({})
const erros = ref<Record<string, string>>({})
const erroGeral = ref('')
const visual = ref<{ focarPrimeiroErro: () => void } | null>(null)
const prefixo = `previa-${useId().replace(/[^\w-]/g, '')}`

const TELAS = [{ valor: 'formulario', rotulo: 'Formulário' }, { valor: 'final', rotulo: 'Tela final' }] as const

// Campo removido: a resposta de teste dele sai.
watch(() => props.formulario.campos, (campos) => {
  const validos = new Set(campos.map(c => c.id))
  respostas.value = Object.fromEntries(Object.entries(respostas.value).filter(([id]) => validos.has(id)))
  erros.value = {}
  erroGeral.value = ''
}, { deep: true })

async function testarEnvio() {
  const encontrados = errosDoFormulario(props.formulario.campos, respostas.value)
  erros.value = encontrados
  const n = Object.keys(encontrados).length
  erroGeral.value = n ? (n === 1 ? 'Confira o campo marcado em vermelho.' : `Confira os ${n} campos marcados em vermelho.`) : ''
  if (n) {
    await nextTick()
    visual.value?.focarPrimeiroErro()
    return
  }
  tela.value = 'final'
}

function recomecar() {
  respostas.value = {}
  erros.value = {}
  erroGeral.value = ''
  tela.value = 'formulario'
}
</script>

<template>
  <div class="overflow-hidden rounded-2xl border border-border bg-card">
    <!-- Barra da prévia -->
    <div class="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
      <div class="flex rounded-lg bg-muted p-0.5 text-xs" role="group" aria-label="O que ver na prévia">
        <button
          v-for="t in TELAS"
          :key="t.valor"
          type="button"
          class="h-7 rounded-md px-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          :class="tela === t.valor ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'"
          :aria-pressed="tela === t.valor"
          @click="tela = t.valor"
        >
          {{ t.rotulo }}
        </button>
      </div>
      <button
        type="button"
        class="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
        title="Limpar as respostas de teste"
        @click="recomecar"
      >
        <i class="fa-solid fa-rotate-left text-[10px]" aria-hidden="true" />
        Limpar
      </button>
    </div>

    <!-- Página (sempre clara, como a pessoa vê) -->
    <div
      class="bg-slate-50 px-3 py-4 font-marca text-slate-900 sm:px-4"
      :class="rolagem ? 'max-h-[calc(100dvh-13rem)] overflow-y-auto overscroll-contain' : ''"
    >
      <img src="/marca/logo-login.webp" alt="" width="400" height="170" class="mx-auto mb-3 block h-8 w-auto select-none" draggable="false">
      <FormularioMoldura :cor="formulario.aparencia.cor">
        <div class="cartao-site px-4 py-6 sm:px-6">
          <FormularioSucesso v-if="tela === 'final'" :aparencia="formulario.aparencia" :titulo="formulario.titulo" previa tag-titulo="h2" />
          <template v-else>
            <p v-if="!formulario.campos.length" class="mb-6 rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
              Nenhum campo ainda. Adicione perguntas ao lado.
            </p>
            <FormularioVisual
              ref="visual"
              v-model:respostas="respostas"
              :formulario="formulario"
              :erros="erros"
              :erro-geral="erroGeral"
              :prefixo="prefixo"
              tag-titulo="h2"
              @enviar="testarEnvio"
            />
          </template>
        </div>
      </FormularioMoldura>
      <p class="mt-3 text-center text-[11px] text-slate-500">Prévia: as respostas daqui não são enviadas.</p>
    </div>
  </div>
</template>
