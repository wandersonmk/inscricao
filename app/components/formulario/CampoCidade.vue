<script setup lang="ts">
// Pergunta "cidade" do formulário público (<FormularioCampoCidade v-model />,
// usada por <FormularioCampo>). Um campo de busca com a lista de cidades da
// região logo abaixo (Salto, Itu, Indaiatuba...): digitar filtra a lista
// (sem ligar para acento), tocar numa cidade escolhe. Quem não acha a sua
// toca em "Minha cidade não está na lista" e escreve livre.
// Teclado: setas andam pela lista, Enter escolhe a cidade marcada (sem cidade
// marcada, o Enter segue para a próxima pergunta), Esc fecha a lista.
// A lista fica embaixo do campo, dentro do cartão (não flutua por cima).
const props = withDefaults(defineProps<{
  idCampo: string
  modelValue: string
  placeholder?: string
  obrigatorio?: boolean
  erro?: string
  descritores?: string
  /** Classes da caixa de texto, as mesmas dos outros campos. */
  classeCaixa: string[]
  alturaCaixa: string
  compacto?: boolean
  /** Lista montada no painel ("Salto - SP"); sem ela, a padrão da região. */
  opcoes?: string[]
}>(), { placeholder: undefined, obrigatorio: false, erro: undefined, descritores: undefined, compacto: false, opcoes: undefined })

const emit = defineEmits<{ 'update:modelValue': [valor: string] }>()

type Opcao = { tipo: 'cidade', cidade: CidadeSugerida } | { tipo: 'manual' }

const caixa = ref<HTMLInputElement | null>(null)
const idLista = computed(() => `${props.idCampo}-lista`)
const lista = computed(() => cidadesDaLista(props.opcoes))
const escolhida = computed(() => lista.value.find(c => valorDaCidade(c) === props.modelValue) ?? null)
/** Escreveu algo fora da lista antes (voltou à pergunta): fica no modo livre. */
const manual = ref(!!props.modelValue && !escolhida.value)
const aberta = ref(false)
const ativa = ref(-1)

/** O que a pessoa digitou, sem o " - SP" do fim. */
const busca = computed(() => chaveDeBusca(props.modelValue.replace(/\s*[-/,]\s*[A-Za-z]{2}$/, '')))

const resultados = computed(() => {
  if (escolhida.value || !busca.value) return lista.value
  const comeca: CidadeSugerida[] = []
  const contem: CidadeSugerida[] = []
  for (const c of lista.value) {
    const chave = chaveDeBusca(c.rotulo ?? c.nome)
    if (chave.startsWith(busca.value) || chaveDeBusca(c.nome).startsWith(busca.value)) comeca.push(c)
    else if (chave.includes(busca.value)) contem.push(c)
  }
  return [...comeca, ...contem]
})

const opcoes = computed<Opcao[]>(() => [
  ...resultados.value.map(cidade => ({ tipo: 'cidade' as const, cidade })),
  { tipo: 'manual' as const }
])
const semResultado = computed(() => !!busca.value && !escolhida.value && !resultados.value.length)
const textoDigitado = computed(() => props.modelValue.trim())

function idOpcao(i: number) {
  return `${props.idCampo}-op-${i}`
}

function abrir() {
  if (manual.value) return
  aberta.value = true
}

function fechar() {
  aberta.value = false
  ativa.value = -1
}

function alternarLista() {
  if (aberta.value) {
    fechar()
    return
  }
  aberta.value = true
  caixa.value?.focus()
}

function marcar(i: number) {
  ativa.value = i
  nextTick(() => document.getElementById(idOpcao(i))?.scrollIntoView({ block: 'nearest' }))
}

function escolher(opcao: Opcao) {
  if (opcao.tipo === 'cidade') {
    emit('update:modelValue', valorDaCidade(opcao.cidade))
    manual.value = false
    fechar()
    return
  }
  // "Minha cidade não está na lista": escreve livre (o que já digitou fica).
  manual.value = true
  if (escolhida.value) emit('update:modelValue', '')
  fechar()
  nextTick(() => caixa.value?.focus())
}

function voltarParaLista() {
  manual.value = false
  if (!escolhida.value) emit('update:modelValue', '')
  aberta.value = true
  nextTick(() => caixa.value?.focus())
}

function digitar(evento: Event) {
  const valor = (evento.target as HTMLInputElement).value
  emit('update:modelValue', valor)
  if (manual.value) return
  aberta.value = true
  // Com algo digitado e cidade parecida, a 1ª já fica marcada: Enter escolhe.
  nextTick(() => {
    ativa.value = busca.value && resultados.value.length ? 0 : -1
  })
}

function teclar(e: KeyboardEvent) {
  if (manual.value || e.isComposing) return
  const n = opcoes.value.length
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    if (!aberta.value) aberta.value = true
    marcar(Math.min(ativa.value + 1, n - 1))
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    if (aberta.value) marcar(Math.max(ativa.value - 1, 0))
  } else if (e.key === 'Enter') {
    const opcao = aberta.value && ativa.value >= 0 ? opcoes.value[ativa.value] : undefined
    if (opcao) {
      // Escolhe a cidade e fica aqui; o próximo Enter segue para a próxima pergunta.
      e.preventDefault()
      escolher(opcao)
    } else {
      fechar()
    }
  } else if (e.key === 'Escape' && aberta.value) {
    e.preventDefault()
    fechar()
  } else if (e.key === 'Tab') {
    fechar()
  }
}
</script>

<template>
  <div>
    <div class="relative">
      <i
        class="fa-solid pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[15px] text-slate-400"
        :class="manual ? 'fa-pen' : 'fa-magnifying-glass'"
        aria-hidden="true"
      />
      <input
        :id="props.idCampo"
        ref="caixa"
        :value="props.modelValue"
        type="text"
        :role="manual ? undefined : 'combobox'"
        autocomplete="off"
        autocapitalize="words"
        spellcheck="false"
        enterkeyhint="next"
        maxlength="80"
        :placeholder="manual ? (props.placeholder || 'Ex.: Campo Grande - MS') : 'Digite para buscar sua cidade'"
        :required="props.obrigatorio"
        :aria-invalid="props.erro ? true : undefined"
        :aria-describedby="props.descritores"
        :aria-autocomplete="manual ? undefined : 'list'"
        :aria-expanded="manual ? undefined : aberta"
        :aria-controls="manual ? undefined : idLista"
        :aria-activedescendant="!manual && aberta && ativa >= 0 ? idOpcao(ativa) : undefined"
        class="pl-11 pr-12"
        :class="[props.classeCaixa, props.alturaCaixa]"
        @input="digitar"
        @focus="abrir"
        @click="abrir"
        @blur="fechar"
        @keydown="teclar"
      >
      <button
        v-if="!manual"
        type="button"
        tabindex="-1"
        class="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
        :aria-label="aberta ? 'Fechar a lista de cidades' : 'Abrir a lista de cidades'"
        @mousedown.prevent
        @click="alternarLista"
      >
        <i class="fa-solid fa-chevron-down text-[13px] transition-transform duration-200" :class="{ 'rotate-180': aberta }" aria-hidden="true" />
      </button>
    </div>

    <!-- Lista de cidades (embaixo do campo, dentro do cartão) -->
    <Transition name="lista">
      <ul
        v-if="aberta && !manual"
        :id="idLista"
        role="listbox"
        aria-label="Cidades"
        class="mt-2 overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-1.5 shadow-[0_12px_32px_-12px_rgb(15_23_42/0.25)]"
        :class="props.compacto ? 'max-h-56' : 'max-h-64 sm:max-h-72'"
      >
        <li v-if="semResultado" class="px-3 py-2.5 text-[15px] text-slate-500" role="presentation">
          Nenhuma cidade da lista com “{{ textoDigitado }}”.
        </li>
        <li
          v-for="(opcao, i) in opcoes"
          :id="idOpcao(i)"
          :key="opcao.tipo === 'cidade' ? valorDaCidade(opcao.cidade) : 'manual'"
          role="option"
          :aria-selected="opcao.tipo === 'cidade' && escolhida === opcao.cidade"
          class="flex cursor-pointer items-center gap-3 rounded-xl px-3 transition-colors"
          :class="[
            props.compacto ? 'min-h-[2.75rem] text-[15px]' : 'min-h-[3rem] text-[16px] sm:text-[17px]',
            ativa === i ? 'bg-[color:var(--cor-fundo)]' : 'hover:bg-slate-50',
            opcao.tipo === 'manual' ? 'mt-1 border-t border-slate-100 text-[color:var(--cor-forte)]' : 'text-slate-900'
          ]"
          @mousedown.prevent
          @click="escolher(opcao)"
          @mousemove="ativa = i"
        >
          <template v-if="opcao.tipo === 'cidade'">
            <i class="fa-solid fa-location-dot w-4 shrink-0 text-center text-[13px] text-slate-400" aria-hidden="true" />
            <span class="min-w-0 flex-1 truncate">{{ opcao.cidade.rotulo ?? opcao.cidade.nome }}</span>
            <span class="shrink-0 text-[13px] text-slate-500">{{ opcao.cidade.uf }}</span>
            <i v-if="escolhida === opcao.cidade" class="fa-solid fa-check shrink-0 text-[14px] text-[color:var(--cor-forte)]" aria-hidden="true" />
          </template>
          <template v-else>
            <i class="fa-solid fa-pen w-4 shrink-0 text-center text-[12px]" aria-hidden="true" />
            <span class="min-w-0 flex-1">
              {{ semResultado ? `Usar “${textoDigitado}” como minha cidade` : 'Minha cidade não está na lista' }}
            </span>
          </template>
        </li>
      </ul>
    </Transition>

    <!-- Modo livre: dica e volta para a lista -->
    <p v-if="manual" class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] leading-snug text-slate-600">
      <span>Escreva a cidade e o estado. Ex.: Campo Grande - MS</span>
      <button
        type="button"
        class="rounded text-[color:var(--cor-forte)] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--cor-suave)]"
        @click="voltarParaLista"
      >
        Ver a lista de cidades
      </button>
    </p>
  </div>
</template>

<style scoped>
.lista-enter-active,
.lista-leave-active {
  transition: opacity 0.16s ease, transform 0.16s ease;
}
.lista-enter-from,
.lista-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
