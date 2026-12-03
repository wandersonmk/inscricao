<script setup lang="ts">
// Palestrantes da palestra (<PainelPalestrasPalestrantes v-model :erro />):
// lista suspensa com os palestrantes já cadastrados (busca pelo nome) e
// "Adicionar novo" quando o nome não existe. Dá para escolher quantos quiser;
// cada um aparece abaixo, na ordem, com "quem é" (o que o público vê no card
// e na página da palestra). Os novos e o "quem é" vão para o cadastro quando a
// palestra é salva. Teclado: setas percorrem a lista, Enter escolhe, Esc fecha.
const props = withDefaults(defineProps<{
  erro?: string
}>(), { erro: undefined })

const escolhidos = defineModel<PalestranteEscolhido[]>({ default: () => [] })

const supabase = useSupabase()
const id = useId()
const idLista = `${id}-lista`
const idInfo = `${id}-info`

const todos = ref<Palestrante[]>([])
const carregando = ref(true)
const texto = ref('')
const aberta = ref(false)
const destaque = ref(-1)
const campo = ref<HTMLInputElement | null>(null)
const lista = ref<HTMLElement | null>(null)
/** Índice do palestrante com o "quem é" aberto para editar. */
const editando = ref<number | null>(null)

onMounted(async () => {
  const { data } = await supabase.from('academy_palestrantes').select('id, nome, sobre').order('nome')
  todos.value = (data ?? []) as Palestrante[]
  carregando.value = false
})

const semAcento = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ')
const limpo = computed(() => texto.value.trim().replace(/\s+/g, ' '))
const cheio = computed(() => escolhidos.value.length >= MAX_PALESTRANTES)

/** Opções: os cadastrados que ainda não estão na palestra (filtrados pelo texto) e, no fim, "Adicionar novo". */
const opcoes = computed(() => {
  const busca = semAcento(limpo.value)
  const usados = new Set(escolhidos.value.map(e => semAcento(e.nome)))
  const existentes = todos.value
    .filter(p => !usados.has(semAcento(p.nome)) && (!busca || semAcento(p.nome).includes(busca)))
    .map(p => ({ tipo: 'existente' as const, chave: p.id, palestrante: p }))
  const jaExiste = !!busca && (todos.value.some(p => semAcento(p.nome) === busca) || usados.has(busca))
  const novo = limpo.value.length >= 2 && !jaExiste
    ? [{ tipo: 'novo' as const, chave: '__novo__', palestrante: null }]
    : []
  return [...existentes, ...novo]
})
const mostrar = computed(() => aberta.value && !cheio.value && (opcoes.value.length > 0 || !carregando.value))
const idOpcao = (i: number) => `${id}-opcao-${i}`

function abrir() {
  if (cheio.value) return
  aberta.value = true
  destaque.value = opcoes.value.length ? 0 : -1
}
function fechar() {
  aberta.value = false
  destaque.value = -1
}

function escolher(i: number) {
  const opcao = opcoes.value[i]
  if (!opcao || cheio.value) return
  if (opcao.tipo === 'existente') {
    const p = opcao.palestrante
    escolhidos.value = [...escolhidos.value, { id: p.id, nome: p.nome, sobre: p.sobre ?? '', sobreOriginal: p.sobre }]
  } else {
    escolhidos.value = [...escolhidos.value, { id: null, nome: limpo.value.slice(0, 120), sobre: '' }]
    // Novo: já abre o "quem é" para preencher.
    editando.value = escolhidos.value.length - 1
  }
  texto.value = ''
  fechar()
  if (opcao.tipo === 'existente') campo.value?.focus()
}

function remover(i: number) {
  escolhidos.value = escolhidos.value.filter((_, j) => j !== i)
  if (editando.value === i) editando.value = null
  else if (editando.value !== null && editando.value > i) editando.value--
}

function mover(i: number, passo: -1 | 1) {
  const j = i + passo
  if (j < 0 || j >= escolhidos.value.length) return
  const lista = [...escolhidos.value]
  ;[lista[i], lista[j]] = [lista[j]!, lista[i]!]
  escolhidos.value = lista
  if (editando.value === i) editando.value = j
  else if (editando.value === j) editando.value = i
}

function atualizar(i: number, campoNome: 'nome' | 'sobre', valor: string) {
  escolhidos.value = escolhidos.value.map((e, j) => (j === i ? { ...e, [campoNome]: valor } : e))
}

function rolarAteDestaque() {
  if (destaque.value < 0) return
  lista.value?.querySelector<HTMLElement>(`#${CSS.escape(idOpcao(destaque.value))}`)?.scrollIntoView({ block: 'nearest' })
}

function aoTeclar(e: KeyboardEvent) {
  if (e.isComposing) return
  const n = opcoes.value.length
  switch (e.key) {
    case 'ArrowDown':
      e.preventDefault()
      if (!mostrar.value) abrir()
      else if (n) destaque.value = (destaque.value + 1) % n
      void nextTick(rolarAteDestaque)
      break
    case 'ArrowUp':
      e.preventDefault()
      if (!mostrar.value) abrir()
      else if (n) destaque.value = (destaque.value - 1 + n) % n
      void nextTick(rolarAteDestaque)
      break
    case 'Enter':
      // Enter nunca envia o formulário daqui: escolhe a opção em destaque.
      e.preventDefault()
      if (mostrar.value && destaque.value >= 0) escolher(destaque.value)
      else if (limpo.value) abrir()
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

function aoDigitar(e: Event) {
  texto.value = (e.target as HTMLInputElement).value
  aberta.value = true
  destaque.value = opcoes.value.length ? 0 : -1
}

const iniciais = (nome: string) => nome.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]!.toUpperCase()).join('')
</script>

<template>
  <div>
    <label :for="id" class="mb-1.5 block text-sm text-muted-foreground">Palestrantes (opcional)</label>

    <!-- Escolhidos, na ordem em que aparecem para o público -->
    <ol v-if="escolhidos.length" class="mb-2 space-y-1.5" aria-label="Palestrantes escolhidos">
      <li
        v-for="(p, i) in escolhidos"
        :key="p.id ?? `novo-${i}`"
        class="rounded-lg border border-border bg-card px-2.5 py-2"
      >
        <div class="flex items-center gap-2.5">
          <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-500/10 text-[11px] text-violet-700 dark:text-violet-300" aria-hidden="true">{{ iniciais(p.nome) }}</span>
          <span class="min-w-0 flex-1">
            <span class="flex items-center gap-1.5 text-sm">
              <span class="truncate">{{ p.nome }}</span>
              <span v-if="!p.id" class="shrink-0 rounded bg-emerald-500/10 px-1.5 py-px text-[10px] text-emerald-700 dark:text-emerald-300">novo</span>
            </span>
            <span class="block truncate text-xs" :class="p.sobre.trim() ? 'text-muted-foreground' : 'text-muted-foreground/60'">
              {{ p.sobre.trim() || 'Sem “quem é”' }}
            </span>
          </span>
          <span class="flex shrink-0 items-center">
            <button
              v-if="escolhidos.length > 1"
              type="button"
              class="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
              :disabled="i === 0"
              :aria-label="`Subir ${p.nome}`"
              @click="mover(i, -1)"
            >
              <i class="fa-solid fa-arrow-up text-[10px]" aria-hidden="true" />
            </button>
            <button
              v-if="escolhidos.length > 1"
              type="button"
              class="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
              :disabled="i === escolhidos.length - 1"
              :aria-label="`Descer ${p.nome}`"
              @click="mover(i, 1)"
            >
              <i class="fa-solid fa-arrow-down text-[10px]" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              :aria-expanded="editando === i"
              :aria-label="`Editar quem é ${p.nome}`"
              @click="editando = editando === i ? null : i"
            >
              <i class="fa-solid fa-pen text-[10px]" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
              :aria-label="`Tirar ${p.nome} desta palestra`"
              @click="remover(i)"
            >
              <i class="fa-solid fa-xmark text-[12px]" aria-hidden="true" />
            </button>
          </span>
        </div>

        <!-- Editar: nome (só os novos) e "quem é" -->
        <div v-if="editando === i" class="mt-2.5 space-y-2.5 border-t border-border pt-2.5">
          <AppInput
            v-if="!p.id"
            :model-value="p.nome"
            label="Nome"
            :maxlength="120"
            @update:model-value="atualizar(i, 'nome', $event)"
          />
          <AppInput
            :model-value="p.sobre"
            label="Quem é (opcional)"
            placeholder="Ex.: Fundador da Agzap, especialista em IA"
            :maxlength="300"
            @update:model-value="atualizar(i, 'sobre', $event)"
          />
          <p class="text-xs text-muted-foreground">
            {{ p.id ? 'O “quem é” fica no cadastro do palestrante e vale para as outras palestras dele.' : 'Entra no cadastro de palestrantes quando você salvar a palestra.' }}
          </p>
        </div>
      </li>
    </ol>

    <!-- Busca / escolha -->
    <div class="relative" @focusout="fechar">
      <i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[12px] text-muted-foreground" aria-hidden="true" />
      <input
        :id="id"
        ref="campo"
        :value="texto"
        type="text"
        role="combobox"
        autocomplete="off"
        aria-autocomplete="list"
        :aria-expanded="mostrar"
        :aria-controls="idLista"
        :aria-activedescendant="mostrar && destaque >= 0 ? idOpcao(destaque) : undefined"
        :aria-invalid="props.erro ? true : undefined"
        :aria-describedby="idInfo"
        :disabled="cheio"
        maxlength="120"
        :placeholder="cheio ? `Máximo de ${MAX_PALESTRANTES} palestrantes` : escolhidos.length ? 'Adicionar outro palestrante' : 'Buscar ou adicionar palestrante'"
        class="h-11 w-full rounded-lg border bg-secondary pl-8 pr-10 text-sm text-foreground transition-[border-color,box-shadow] placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-60"
        :class="props.erro ? 'border-destructive focus-visible:ring-destructive/50' : 'border-border focus-visible:ring-primary/50'"
        @input="aoDigitar"
        @keydown="aoTeclar"
        @click="aberta ? undefined : abrir()"
        @focus="abrir"
      >
      <button
        type="button"
        tabindex="-1"
        class="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
        :aria-label="mostrar ? 'Fechar a lista' : 'Mostrar os palestrantes'"
        @mousedown.prevent
        @click="mostrar ? fechar() : (abrir(), campo?.focus())"
      >
        <i class="fa-solid fa-chevron-down text-[11px] transition-transform" :class="{ 'rotate-180': mostrar }" aria-hidden="true" />
      </button>

      <ul
        v-show="mostrar"
        :id="idLista"
        ref="lista"
        role="listbox"
        aria-label="Palestrantes"
        class="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto overscroll-contain rounded-xl border border-border bg-card py-1 text-sm shadow-[0_12px_32px_-8px_rgb(15_23_42/0.25)]"
      >
        <li
          v-for="(o, i) in opcoes"
          :id="idOpcao(i)"
          :key="o.chave"
          role="option"
          :aria-selected="i === destaque"
          class="flex cursor-pointer items-center gap-2.5 px-3 py-2"
          :class="i === destaque ? 'bg-muted text-foreground' : 'text-foreground/90'"
          @mousedown.prevent
          @mousemove="destaque = i"
          @click="escolher(i)"
        >
          <template v-if="o.tipo === 'existente'">
            <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-500/10 text-[10px] text-violet-700 dark:text-violet-300" aria-hidden="true">{{ iniciais(o.palestrante.nome) }}</span>
            <span class="min-w-0 flex-1">
              <span class="block truncate">{{ o.palestrante.nome }}</span>
              <span v-if="o.palestrante.sobre" class="block truncate text-xs text-muted-foreground">{{ o.palestrante.sobre }}</span>
            </span>
          </template>
          <template v-else>
            <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" aria-hidden="true">
              <i class="fa-solid fa-plus text-[11px]" />
            </span>
            <span class="min-w-0 flex-1 truncate">Adicionar “{{ limpo }}” como novo palestrante</span>
          </template>
        </li>
        <li v-if="!opcoes.length" class="px-3 py-2.5 text-xs text-muted-foreground">
          {{ carregando ? 'Carregando...' : todos.length ? 'Todos os cadastrados já estão nesta palestra. Digite um nome para adicionar outro.' : 'Nenhum palestrante cadastrado ainda. Digite o nome para adicionar.' }}
        </li>
      </ul>
    </div>

    <p :id="idInfo" class="mt-1.5 text-xs" :class="props.erro ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'">
      {{ props.erro || 'Escolha da lista ou digite um nome novo. Aparecem no site, no card e na página da palestra, nesta ordem.' }}
    </p>
  </div>
</template>
