<script setup lang="ts">
// Campo de texto com lista de sugestões (<PainelFormulariosCampoComSugestoes
// v-model :sugestoes label />): dá para escolher uma sugestão ou escrever o
// próprio texto. Teclado: seta para baixo/cima abre e percorre a lista, Enter
// escolhe, Esc fecha (sem fechar o modal em volta). Mostra o contador de letras.
const props = withDefaults(defineProps<{
  label: string
  sugestoes: string[]
  placeholder?: string
  /** Limite de letras (mostra o contador). */
  max?: number
  erro?: string
  /** Frase curta embaixo do campo. */
  ajuda?: string
  id?: string
}>(), { placeholder: '', max: 40, erro: undefined, ajuda: undefined, id: undefined })

const valor = defineModel<string>({ default: '' })

const idGerado = useId()
const idCampo = computed(() => props.id || idGerado)
const idLista = computed(() => `${idCampo.value}-lista`)
const idInfo = computed(() => `${idCampo.value}-info`)

const campo = ref<HTMLInputElement | null>(null)
const lista = ref<HTMLElement | null>(null)
const aberta = ref(false)
/** Texto digitado que filtra a lista ('' = todas). */
const filtro = ref('')
const destaque = ref(-1)

function semAcento(texto: string) {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

const visiveis = computed(() => {
  const f = semAcento(filtro.value)
  return f ? props.sugestoes.filter(s => semAcento(s).includes(f)) : props.sugestoes
})
const mostrar = computed(() => aberta.value && visiveis.value.length > 0)
const tamanho = computed(() => valor.value.length)

function idOpcao(i: number) {
  return `${idCampo.value}-opcao-${i}`
}

function abrir(todas: boolean, ponta: 'inicio' | 'fim' = 'inicio') {
  if (todas) filtro.value = ''
  aberta.value = true
  const atual = visiveis.value.findIndex(s => s === valor.value)
  destaque.value = atual >= 0 ? atual : ponta === 'fim' ? visiveis.value.length - 1 : 0
  void nextTick(rolarAteDestaque)
}

function fechar() {
  aberta.value = false
  destaque.value = -1
}

function escolher(sugestao: string) {
  valor.value = sugestao.slice(0, props.max)
  filtro.value = ''
  fechar()
  campo.value?.focus()
}

function rolarAteDestaque() {
  if (destaque.value < 0) return
  lista.value?.querySelector<HTMLElement>(`#${CSS.escape(idOpcao(destaque.value))}`)?.scrollIntoView({ block: 'nearest' })
}

function aoDigitar(evento: Event) {
  const texto = (evento.target as HTMLInputElement).value
  valor.value = texto
  filtro.value = texto
  aberta.value = true
  destaque.value = -1
}

function mover(passo: 1 | -1) {
  const n = visiveis.value.length
  if (!n) return
  destaque.value = destaque.value < 0
    ? (passo > 0 ? 0 : n - 1)
    : (destaque.value + passo + n) % n
  void nextTick(rolarAteDestaque)
}

function aoTeclar(e: KeyboardEvent) {
  if (e.isComposing) return
  switch (e.key) {
    case 'ArrowDown':
      e.preventDefault()
      if (!mostrar.value) abrir(e.altKey || !filtro.value)
      else if (!e.altKey) mover(1)
      break
    case 'ArrowUp':
      e.preventDefault()
      if (!mostrar.value) abrir(!filtro.value, 'fim')
      else mover(-1)
      break
    case 'Enter':
      if (mostrar.value && destaque.value >= 0) {
        e.preventDefault()
        const escolhida = visiveis.value[destaque.value]
        if (escolhida !== undefined) escolher(escolhida)
      }
      break
    case 'Escape':
      if (mostrar.value) {
        // Só fecha a lista (o modal em volta continua aberto).
        e.preventDefault()
        e.stopPropagation()
        fechar()
      }
      break
    case 'Tab':
      fechar()
      break
  }
}

function alternar() {
  if (mostrar.value) fechar()
  else abrir(true)
  campo.value?.focus()
}
</script>

<template>
  <div>
    <label :for="idCampo" class="mb-1.5 block text-sm text-muted-foreground">{{ label }}</label>
    <div class="relative" @focusout="fechar">
      <input
        :id="idCampo"
        ref="campo"
        :value="valor"
        type="text"
        role="combobox"
        autocomplete="off"
        aria-autocomplete="list"
        :aria-expanded="mostrar"
        :aria-controls="idLista"
        :aria-activedescendant="mostrar && destaque >= 0 ? idOpcao(destaque) : undefined"
        :aria-invalid="erro ? true : undefined"
        :aria-describedby="idInfo"
        :maxlength="max"
        :placeholder="placeholder"
        class="h-11 w-full rounded-lg border bg-secondary pl-3 pr-10 text-sm text-foreground transition-[border-color,box-shadow] placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2"
        :class="erro ? 'border-destructive focus-visible:ring-destructive/50' : 'border-border focus-visible:ring-primary/50'"
        @input="aoDigitar"
        @keydown="aoTeclar"
        @click="aberta ? undefined : abrir(true)"
      >
      <button
        type="button"
        tabindex="-1"
        class="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
        :aria-label="mostrar ? 'Fechar sugestões' : 'Mostrar sugestões'"
        @mousedown.prevent
        @click="alternar"
      >
        <i class="fa-solid fa-chevron-down text-[11px] transition-transform" :class="{ 'rotate-180': mostrar }" aria-hidden="true" />
      </button>

      <ul
        v-show="mostrar"
        :id="idLista"
        ref="lista"
        role="listbox"
        :aria-label="label"
        class="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto overscroll-contain rounded-xl border border-border bg-card py-1 text-sm shadow-[0_12px_32px_-8px_rgb(15_23_42/0.25)]"
      >
        <li
          v-for="(sugestao, i) in visiveis"
          :id="idOpcao(i)"
          :key="sugestao"
          role="option"
          :aria-selected="sugestao === valor"
          class="flex cursor-pointer items-center gap-2 px-3 py-2"
          :class="i === destaque ? 'bg-muted text-foreground' : 'text-foreground/90'"
          @mousedown.prevent
          @mousemove="destaque = i"
          @click="escolher(sugestao)"
        >
          <span class="min-w-0 flex-1 truncate">{{ sugestao }}</span>
          <i v-if="sugestao === valor" class="fa-solid fa-check text-[11px] text-violet-600 dark:text-violet-300" aria-hidden="true" />
        </li>
      </ul>
    </div>

    <div :id="idInfo" class="mt-1.5 flex items-start justify-between gap-3 text-xs">
      <p v-if="erro" class="text-red-600 dark:text-red-400">{{ erro }}</p>
      <p v-else-if="ajuda" class="text-muted-foreground">{{ ajuda }}</p>
      <span v-else />
      <span
        class="shrink-0 tabular-nums"
        :class="tamanho >= max ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground'"
        :aria-label="`${tamanho} de ${max} letras`"
      >{{ tamanho }}/{{ max }}</span>
    </div>
  </div>
</template>
