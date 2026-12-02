<script setup lang="ts">
// Lista de cidades da pergunta "cidade" (<PainelFormulariosListaCidades
// v-model="campo.opcoes" />): uma cidade por linha ("Salto - SP"), na ordem em
// que aparecem para a pessoa. Sem lista própria vale a padrão (Salto e
// região); o modelo fica vazio (undefined) nesse caso.
// "salto/sp" ou "Salto, SP" viram "Salto - SP" ao sair do campo.
const props = defineProps<{ idBase: string }>()
const lista = defineModel<string[] | undefined>()

const idTexto = `${props.idBase}-cidades`
const idAjuda = `${props.idBase}-cidades-ajuda`

function textoDe(l?: string[]) {
  return (l?.length ? l : LISTA_PADRAO_CIDADES).join('\n')
}
function linhasDe(t: string) {
  return [...new Set(t.split('\n').map(arrumarLinhaCidade).filter(Boolean))]
}
function igual(a: string[], b: string[]) {
  return a.length === b.length && a.every((v, i) => v === b[i])
}

const texto = ref(textoDe(lista.value))
const linhas = computed(() => linhasDe(texto.value))
const padrao = computed(() => !lista.value?.length)
const semEstado = computed(() => linhas.value.filter(l => !/ - [A-Z]{2}$/.test(l)))
const passou = computed(() => linhas.value.length > MAX_CIDADES)

function emitir() {
  const l = linhas.value
  lista.value = !l.length || igual(l, LISTA_PADRAO_CIDADES) ? undefined : l.slice(0, MAX_CIDADES)
}

// Mudou por fora (IA, desfazer, outro formulário): mostra a lista nova.
watch(lista, (v) => {
  const atual = linhas.value.slice(0, MAX_CIDADES)
  if (!atual.length && !v?.length) return
  if (!igual(atual, v?.length ? v : LISTA_PADRAO_CIDADES)) texto.value = textoDe(v)
})

function digitar(evento: Event) {
  texto.value = (evento.target as HTMLTextAreaElement).value
  emitir()
}

function arrumar() {
  if (linhas.value.length) texto.value = linhas.value.join('\n')
}

function ordenar() {
  texto.value = [...linhas.value].sort((a, b) => a.localeCompare(b, 'pt-BR')).join('\n')
  emitir()
}

function restaurar() {
  texto.value = LISTA_PADRAO_CIDADES.join('\n')
  emitir()
}
</script>

<template>
  <div>
    <label :for="idTexto" class="mb-1.5 block text-sm text-muted-foreground">Cidades da lista</label>
    <p :id="idAjuda" class="mb-2 text-xs text-muted-foreground">
      Uma cidade por linha, com o estado: <span class="text-foreground">Salto - SP</span>. A pessoa busca nessa lista,
      na mesma ordem daqui; quem não acha a sua escreve livre.
    </p>
    <textarea
      :id="idTexto"
      :value="texto"
      rows="9"
      spellcheck="false"
      :aria-describedby="idAjuda"
      :aria-invalid="passou ? true : undefined"
      class="w-full resize-y rounded-lg border border-border bg-secondary px-3 py-2.5 text-sm leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
      @input="digitar"
      @blur="arrumar"
    />
    <div class="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
      <span>
        <span class="tabular-nums text-foreground">{{ linhas.length }}</span> {{ linhas.length === 1 ? 'cidade' : 'cidades' }}
        · {{ padrao ? 'lista padrão (Salto e região)' : 'lista deste formulário' }}
      </span>
      <span class="flex flex-wrap gap-1">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md px-2 py-1 transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          @click="ordenar"
        >
          <i class="fa-solid fa-arrow-down-a-z text-[11px]" aria-hidden="true" />
          Ordem alfabética
        </button>
        <button
          v-if="!padrao"
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-violet-700 transition-colors hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300 dark:hover:bg-violet-500/10"
          @click="restaurar"
        >
          <i class="fa-solid fa-rotate-left text-[11px]" aria-hidden="true" />
          Voltar para a lista padrão
        </button>
      </span>
    </div>
    <p v-if="passou" class="mt-1.5 text-xs text-red-600 dark:text-red-300" role="alert">
      Cabem até {{ MAX_CIDADES }} cidades. As que passarem disso ficam de fora ao salvar.
    </p>
    <p v-else-if="semEstado.length" class="mt-1.5 text-xs text-amber-700 dark:text-amber-300">
      Sem o estado: {{ semEstado.slice(0, 4).join(', ') }}{{ semEstado.length > 4 ? '...' : '' }}.
      Com o estado ("Cidade - UF") a resposta entra no mapa de regiões.
    </p>
  </div>
</template>
