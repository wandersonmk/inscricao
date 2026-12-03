<script setup lang="ts">
// Construtor de campos (<PainelFormulariosConstrutor v-model="campos" />):
// adicionar por tipo, reordenar (arrastando pela alça, com ↑ ↓ ou com as setas
// do teclado na alça), editar rótulo, ajuda, obrigatório, opções e faixa da
// escala, trocar o tipo e remover (com confirmação na linha).
// Opcional: `tipos` limita os tipos que dá para adicionar (as palestras não
// usam nome e WhatsApp, que já são fixos) e `textoVazio` troca o aviso da
// lista vazia; `maximo` muda o limite de campos.
const campos = defineModel<CampoFormulario[]>({ required: true })
const props = withDefaults(defineProps<{
  tipos?: TipoCampo[]
  textoVazio?: string
  maximo?: number
}>(), { tipos: () => LISTA_TIPOS_CAMPO, textoVazio: 'Nenhuma pergunta ainda. Use "Adicionar campo" abaixo.', maximo: 40 })

const MAXIMO = computed(() => props.maximo)
const TIPOS_TEXTO: TipoCampo[] = ['nome', 'whatsapp', 'email', 'cidade', 'texto', 'texto_longo', 'numero', 'data', 'lista']
const ROTULO_INICIAL: Partial<Record<TipoCampo, string>> = {
  nome: 'Seu nome',
  whatsapp: 'Seu WhatsApp',
  email: 'Seu e-mail',
  cidade: 'Sua cidade',
  sim_nao: 'Você já fez algum curso de tecnologia?',
  escala: 'De 0 a 10, quanto você quer começar logo?'
}

const aberto = ref<string | null>(null)
const removendo = ref<string | null>(null)
const menuTipos = ref(false)
const idLista = useId()

const opcoesTipo = computed(() => props.tipos.map(t => ({ valor: t, rotulo: TIPOS_CAMPO[t].rotulo })))
const opcoesMin = Array.from({ length: 10 }, (_, n) => ({ valor: String(n), rotulo: String(n) }))
function opcoesMax(min: number) {
  return Array.from({ length: 10 - min }, (_, i) => ({ valor: String(min + 1 + i), rotulo: String(min + 1 + i) }))
}

const semWhatsapp = computed(() => props.tipos.includes('whatsapp') && !campos.value.some(c => c.tipo === 'whatsapp'))
const semNome = computed(() => props.tipos.includes('nome') && !campos.value.some(c => c.tipo === 'nome'))

function focar(seletor: string) {
  nextTick(() => document.querySelector<HTMLElement>(seletor)?.focus())
}

function atualizar(i: number, mudancas: Partial<CampoFormulario>) {
  const lista = [...campos.value]
  const atual = lista[i]
  if (!atual) return
  lista[i] = { ...atual, ...mudancas }
  campos.value = lista
}

function adicionar(tipo: TipoCampo) {
  if (campos.value.length >= MAXIMO.value) return
  const rotulo = ROTULO_INICIAL[tipo] ?? 'Nova pergunta'
  const campo: CampoFormulario = {
    id: idDoCampo(rotulo, campos.value.map(c => c.id)),
    tipo,
    rotulo,
    obrigatorio: tipo === 'nome' || tipo === 'whatsapp'
  }
  if (TIPOS_CAMPO[tipo].opcoes) campo.opcoes = ['Opção 1', 'Opção 2']
  if (tipo === 'whatsapp') campo.ajuda = 'Com DDD. É por ele que vamos falar com você.'
  if (tipo === 'escala') {
    campo.min = 0
    campo.max = 10
    campo.rotuloMin = 'Nada'
    campo.rotuloMax = 'Muito'
  }
  campos.value = [...campos.value, campo]
  aberto.value = campo.id
  menuTipos.value = false
  focar(`#${CSS.escape(`${idLista}-${campo.id}-rotulo`)}`)
}

function mudarTipo(i: number, tipo: TipoCampo) {
  const atual = campos.value[i]
  if (!atual || atual.tipo === tipo) return
  const novo: CampoFormulario = { id: atual.id, tipo, rotulo: atual.rotulo, obrigatorio: atual.obrigatorio }
  if (atual.ajuda) novo.ajuda = atual.ajuda
  if (atual.placeholder && TIPOS_TEXTO.includes(tipo)) novo.placeholder = atual.placeholder
  if (TIPOS_CAMPO[tipo].opcoes) novo.opcoes = atual.opcoes?.length ? atual.opcoes : ['Opção 1', 'Opção 2']
  if (tipo === 'escala') {
    novo.min = atual.min ?? 0
    novo.max = atual.max ?? 10
  }
  const lista = [...campos.value]
  lista[i] = novo
  campos.value = lista
}

const anuncio = ref('')

function mover(i: number, passo: -1 | 1, foco: 'botao' | 'alca' = 'botao') {
  const j = i + passo
  const nova = [...campos.value]
  const a = nova[i]
  const b = nova[j]
  if (!a || !b) return
  nova[i] = b
  nova[j] = a
  campos.value = nova
  anuncio.value = `"${a.rotulo}" agora é a pergunta ${j + 1} de ${nova.length}.`
  // O foco acompanha o campo que mudou de lugar (num botão que ainda funciona).
  let alvo = foco === 'alca' ? 'alca' : passo < 0 ? 'subir' : 'descer'
  if (alvo === 'subir' && j === 0) alvo = 'descer'
  if (alvo === 'descer' && j === nova.length - 1) alvo = 'subir'
  focar(`#${CSS.escape(`${idLista}-${a.id}-${alvo}`)}`)
}

// ---- Arrastar pela alça (mouse ou dedo) -----------------------------------------
// O campo acompanha o ponteiro e uma linha mostra onde ele vai entrar. Perto da
// borda da área com rolagem, a lista rola sozinha. Esc cancela.
const lista = ref<{ $el: HTMLElement } | null>(null)
const arrastando = ref<string | null>(null)
const deslocamento = ref(0)
const destino = ref<number | null>(null)
const linhaTopo = ref(0)
let arraste: { origem: number, inicioY: number, inicioRolagem: number, rolador: HTMLElement, ativo: boolean } | null = null
let ponteiroY = 0
let quadro = 0

function rolavel(el: HTMLElement | null): HTMLElement {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p)
    if ((overflowY === 'auto' || overflowY === 'scroll') && p.scrollHeight > p.clientHeight) return p
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement
}

function itensDaLista(): HTMLElement[] {
  const ol = lista.value?.$el
  return ol ? Array.from(ol.querySelectorAll<HTMLElement>(':scope > li[data-campo]')) : []
}

function iniciarArraste(e: PointerEvent, i: number) {
  if (e.button !== 0 || campos.value.length < 2 || !lista.value) return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  const rolador = rolavel(lista.value.$el)
  arraste = { origem: i, inicioY: e.clientY, inicioRolagem: rolador.scrollTop, rolador, ativo: false }
  ponteiroY = e.clientY
}

function posicionar() {
  const ol = lista.value?.$el
  if (!arraste || !ol) return
  deslocamento.value = ponteiroY - arraste.inicioY + (arraste.rolador.scrollTop - arraste.inicioRolagem)
  const y = ponteiroY - ol.getBoundingClientRect().top
  const itens = itensDaLista()
  let d = itens.length
  for (let k = 0; k < itens.length; k++) {
    const item = itens[k]!
    if (y < item.offsetTop + item.offsetHeight / 2) {
      d = k
      break
    }
  }
  // Soltar no mesmo lugar não muda nada: sem linha.
  destino.value = d === arraste.origem || d === arraste.origem + 1 ? null : d
  if (destino.value === null) return
  const alvo = itens[d]
  const ultimo = itens[itens.length - 1]
  linhaTopo.value = alvo ? alvo.offsetTop - 5 : ultimo ? ultimo.offsetTop + ultimo.offsetHeight + 3 : 0
}

function rolarSozinho() {
  if (!arraste?.ativo) return
  const r = arraste.rolador
  const pagina = r === document.scrollingElement || r === document.documentElement
  const topo = pagina ? 72 : r.getBoundingClientRect().top
  const fundo = pagina ? window.innerHeight : r.getBoundingClientRect().bottom
  const margem = 56
  let passo = 0
  if (ponteiroY < topo + margem) passo = -Math.ceil((topo + margem - ponteiroY) / 4)
  else if (ponteiroY > fundo - margem) passo = Math.ceil((ponteiroY - (fundo - margem)) / 4)
  if (passo) {
    r.scrollTop += passo
    posicionar()
  }
  quadro = requestAnimationFrame(rolarSozinho)
}

function moverArraste(e: PointerEvent) {
  if (!arraste) return
  ponteiroY = e.clientY
  if (!arraste.ativo) {
    if (Math.abs(ponteiroY - arraste.inicioY) < 4) return
    arraste.ativo = true
    arrastando.value = campos.value[arraste.origem]?.id ?? null
    removendo.value = null
    window.addEventListener('keydown', escParaCancelar, true)
    quadro = requestAnimationFrame(rolarSozinho)
  }
  posicionar()
}

function encerrarArraste() {
  cancelAnimationFrame(quadro)
  if (import.meta.client) window.removeEventListener('keydown', escParaCancelar, true)
  arraste = null
  arrastando.value = null
  deslocamento.value = 0
  destino.value = null
}

function soltar() {
  const origem = arraste?.ativo ? arraste.origem : null
  const d = destino.value
  encerrarArraste()
  if (origem === null || d === null) return
  const novo = d > origem ? d - 1 : d
  const nova = [...campos.value]
  const [item] = nova.splice(origem, 1)
  if (!item || novo === origem) return
  nova.splice(novo, 0, item)
  campos.value = nova
  anuncio.value = `"${item.rotulo}" agora é a pergunta ${novo + 1} de ${nova.length}.`
}

/** Esc durante o arraste cancela (sem fechar o modal em volta). */
function escParaCancelar(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  e.preventDefault()
  e.stopPropagation()
  encerrarArraste()
}

onBeforeUnmount(encerrarArraste)

function remover(i: number) {
  const campo = campos.value[i]
  if (!campo) return
  campos.value = campos.value.filter((_, k) => k !== i)
  removendo.value = null
  if (aberto.value === campo.id) aberto.value = null
}

// ---- Opções (escolha, várias, lista) -------------------------------------------
function mudarOpcao(i: number, j: number, texto: string) {
  const opcoes = [...(campos.value[i]?.opcoes ?? [])]
  opcoes[j] = texto
  atualizar(i, { opcoes })
}
function adicionarOpcao(i: number, depois?: number) {
  const campo = campos.value[i]
  if (!campo) return
  const opcoes = [...(campo.opcoes ?? [])]
  if (opcoes.length >= 30) return
  const lugar = depois === undefined ? opcoes.length : depois + 1
  opcoes.splice(lugar, 0, '')
  atualizar(i, { opcoes })
  focar(`#${CSS.escape(`${idLista}-${campo.id}-opcao-${lugar}`)}`)
}
function removerOpcao(i: number, j: number) {
  const opcoes = (campos.value[i]?.opcoes ?? []).filter((_, k) => k !== j)
  atualizar(i, { opcoes })
}

function resumoCampo(c: CampoFormulario) {
  if (c.tipo === 'cidade') return c.opcoes?.length ? `Lista com ${c.opcoes.length} cidades` : 'Lista de Salto e região, com busca'
  if (c.opcoes) return `${c.opcoes.filter(o => o.trim()).length} opções`
  if (c.tipo === 'escala') return `de ${c.min ?? 0} a ${c.max ?? 10}`
  return TIPOS_CAMPO[c.tipo].dica
}
</script>

<template>
  <div class="space-y-3">
    <p v-if="semNome || semWhatsapp" class="flex items-start gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
      <i class="fa-solid fa-circle-info mt-0.5" aria-hidden="true" />
      <span>
        <template v-if="semWhatsapp">Sem um campo de WhatsApp, a equipe não tem como chamar o lead e a região pelo DDD fica de fora.</template>
        <template v-else>Sem um campo de nome, o lead aparece como "Sem nome" nas respostas.</template>
      </span>
    </p>

    <p v-if="!campos.length" class="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
      {{ textoVazio }}
    </p>

    <p class="sr-only" aria-live="polite">{{ anuncio }}</p>

    <TransitionGroup
      v-if="campos.length"
      ref="lista"
      tag="ol"
      name="lista-campos"
      class="relative space-y-2"
      :class="{ 'select-none': arrastando }"
    >
      <li
        v-for="(campo, i) in campos"
        :key="campo.id"
        :data-campo="campo.id"
        class="rounded-xl border bg-card"
        :class="[
          aberto === campo.id ? 'border-violet-500/40 ring-1 ring-violet-500/20' : 'border-border',
          arrastando === campo.id
            ? 'relative z-10 opacity-90 shadow-[0_18px_40px_-12px_rgb(15_23_42/0.35)] ring-2 ring-violet-500/40'
            : 'transition-colors'
        ]"
        :style="arrastando === campo.id ? { transform: `translateY(${deslocamento}px)` } : undefined"
      >
        <!-- Linha do campo -->
        <div class="flex items-center gap-1.5 px-1.5 py-2 sm:gap-2.5 sm:px-2">
          <button
            :id="`${idLista}-${campo.id}-alca`"
            type="button"
            class="alca flex h-8 w-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:pointer-events-none disabled:opacity-30"
            :class="arrastando === campo.id ? 'cursor-grabbing text-violet-600 dark:text-violet-300' : 'cursor-grab text-muted-foreground/70'"
            :disabled="campos.length < 2"
            :aria-label="`Mudar a ordem de: ${campo.rotulo || 'Sem pergunta'}. Arraste, ou use as setas para cima e para baixo.`"
            title="Arraste para mudar a ordem"
            @pointerdown="iniciarArraste($event, i)"
            @pointermove="moverArraste"
            @pointerup="soltar"
            @pointercancel="encerrarArraste"
            @keydown.up.prevent="mover(i, -1, 'alca')"
            @keydown.down.prevent="mover(i, 1, 'alca')"
          >
            <i class="fa-solid fa-grip-vertical text-[13px]" aria-hidden="true" />
          </button>
          <span class="w-4 shrink-0 text-center text-xs tabular-nums text-muted-foreground">{{ i + 1 }}</span>
          <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-300">
            <PainelFormulariosIconeTipo :tipo="campo.tipo" class="text-[12px]" />
          </span>
          <button
            type="button"
            class="min-w-0 flex-1 rounded-lg py-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
            :aria-expanded="aberto === campo.id"
            :aria-controls="`${idLista}-${campo.id}-detalhes`"
            @click="aberto = aberto === campo.id ? null : campo.id"
          >
            <span class="block truncate text-sm">
              {{ campo.rotulo || 'Sem pergunta' }}
              <span v-if="campo.obrigatorio" class="text-rose-600 dark:text-rose-400" title="Obrigatório">*</span>
            </span>
            <span class="block truncate text-xs text-muted-foreground">{{ TIPOS_CAMPO[campo.tipo].rotulo }} · {{ resumoCampo(campo) }}</span>
          </button>

          <template v-if="removendo === campo.id">
            <span class="hidden text-xs text-muted-foreground sm:inline">Remover?</span>
            <AppButton variant="destructive" size="sm" class="!h-8 !px-2.5 text-xs" @click="remover(i)">Remover</AppButton>
            <AppButton variant="ghost" size="sm" class="!h-8 !px-2.5 text-xs" @click="removendo = null">Cancelar</AppButton>
          </template>
          <div v-else class="flex shrink-0 items-center">
            <button
              :id="`${idLista}-${campo.id}-subir`"
              type="button"
              class="botao-icone"
              :disabled="i === 0"
              :aria-label="`Subir: ${campo.rotulo}`"
              title="Subir"
              @click="mover(i, -1)"
            >
              <i class="fa-solid fa-arrow-up text-[11px]" aria-hidden="true" />
            </button>
            <button
              :id="`${idLista}-${campo.id}-descer`"
              type="button"
              class="botao-icone"
              :disabled="i === campos.length - 1"
              :aria-label="`Descer: ${campo.rotulo}`"
              title="Descer"
              @click="mover(i, 1)"
            >
              <i class="fa-solid fa-arrow-down text-[11px]" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="botao-icone"
              :class="{ '!text-violet-600 dark:!text-violet-300': aberto === campo.id }"
              :aria-label="`Editar: ${campo.rotulo}`"
              title="Editar"
              @click="aberto = aberto === campo.id ? null : campo.id"
            >
              <i class="fa-solid fa-pen text-[11px]" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="botao-icone hover:!bg-rose-500/10 hover:!text-rose-600 dark:hover:!text-rose-400"
              :aria-label="`Remover: ${campo.rotulo}`"
              title="Remover"
              @click="removendo = campo.id"
            >
              <i class="fa-regular fa-trash-can text-[11px]" aria-hidden="true" />
            </button>
          </div>
        </div>

        <!-- Detalhes -->
        <div v-if="aberto === campo.id" :id="`${idLista}-${campo.id}-detalhes`" class="grid gap-3 border-t border-border px-3 py-3 sm:grid-cols-2 sm:px-4">
          <AppInput
            :id="`${idLista}-${campo.id}-rotulo`"
            class="sm:col-span-2"
            label="Pergunta"
            :model-value="campo.rotulo"
            :maxlength="200"
            :erro="campo.rotulo.trim() ? undefined : 'Escreva a pergunta (sem ela o campo some ao salvar).'"
            @update:model-value="atualizar(i, { rotulo: $event })"
          />
          <AppSelect
            label="Tipo"
            :model-value="campo.tipo"
            :opcoes="opcoesTipo"
            @update:model-value="mudarTipo(i, $event as TipoCampo)"
          />
          <div class="flex items-end pb-2">
            <PainelInterruptor
              :model-value="campo.obrigatorio"
              rotulo="Obrigatório"
              @update:model-value="atualizar(i, { obrigatorio: $event })"
            />
          </div>
          <AppInput
            class="sm:col-span-2"
            label="Texto de ajuda (opcional)"
            placeholder="Uma frase curta embaixo da pergunta"
            :model-value="campo.ajuda ?? ''"
            :maxlength="300"
            @update:model-value="atualizar(i, { ajuda: $event })"
          />
          <AppInput
            v-if="TIPOS_TEXTO.includes(campo.tipo) && campo.tipo !== 'data'"
            class="sm:col-span-2"
            :label="campo.tipo === 'lista'
              ? 'Texto antes de escolher (opcional)'
              : campo.tipo === 'cidade' ? 'Exemplo para quem escreve outra cidade (opcional)' : 'Exemplo dentro do campo (opcional)'"
            :placeholder="campo.tipo === 'lista' ? 'Toque para escolher' : campo.tipo === 'cidade' ? 'Ex.: Campo Grande - MS' : 'Ex.: Salto - SP'"
            :model-value="campo.placeholder ?? ''"
            :maxlength="120"
            @update:model-value="atualizar(i, { placeholder: $event })"
          />

          <!-- Cidade: a lista em que a pessoa busca -->
          <PainelFormulariosListaCidades
            v-if="campo.tipo === 'cidade'"
            :id-base="`${idLista}-${campo.id}`"
            class="sm:col-span-2"
            :model-value="campo.opcoes"
            @update:model-value="atualizar(i, { opcoes: $event })"
          />

          <!-- Opções -->
          <fieldset v-if="TIPOS_CAMPO[campo.tipo].opcoes" class="sm:col-span-2">
            <legend class="mb-1.5 text-sm text-muted-foreground">Opções</legend>
            <ul class="space-y-1.5">
              <li v-for="(opcao, j) in campo.opcoes ?? []" :key="j" class="flex items-center gap-2">
                <i class="fa-regular w-4 text-center text-xs text-muted-foreground" :class="campo.tipo === 'multipla' ? 'fa-square' : 'fa-circle'" aria-hidden="true" />
                <input
                  :id="`${idLista}-${campo.id}-opcao-${j}`"
                  :value="opcao"
                  type="text"
                  maxlength="120"
                  :aria-label="`Opção ${j + 1}`"
                  placeholder="Escreva a opção"
                  class="h-9 min-w-0 flex-1 rounded-lg border border-border bg-secondary px-3 text-sm placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                  @input="mudarOpcao(i, j, ($event.target as HTMLInputElement).value)"
                  @keydown.enter.prevent="adicionarOpcao(i, j)"
                >
                <button
                  type="button"
                  class="botao-icone"
                  :disabled="(campo.opcoes?.length ?? 0) <= 1"
                  :aria-label="`Tirar a opção ${opcao || j + 1}`"
                  title="Tirar opção"
                  @click="removerOpcao(i, j)"
                >
                  <i class="fa-solid fa-xmark text-[11px]" aria-hidden="true" />
                </button>
              </li>
            </ul>
            <button
              type="button"
              class="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-violet-700 transition-colors hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 dark:text-violet-300 dark:hover:bg-violet-500/10"
              :disabled="(campo.opcoes?.length ?? 0) >= 30"
              @click="adicionarOpcao(i)"
            >
              <i class="fa-solid fa-plus text-[10px]" aria-hidden="true" />
              Adicionar opção
            </button>
            <span class="ml-2 text-xs text-muted-foreground">Enter cria a próxima.</span>
          </fieldset>

          <!-- Escala -->
          <template v-if="campo.tipo === 'escala'">
            <AppSelect
              label="Nota mínima"
              :model-value="String(campo.min ?? 0)"
              :opcoes="opcoesMin"
              @update:model-value="atualizar(i, { min: Number($event), max: Math.max(Number($event) + 1, campo.max ?? 10) })"
            />
            <AppSelect
              label="Nota máxima"
              :model-value="String(campo.max ?? 10)"
              :opcoes="opcoesMax(campo.min ?? 0)"
              @update:model-value="atualizar(i, { max: Number($event) })"
            />
            <AppInput
              label="Texto da menor nota (opcional)"
              placeholder="Ex.: Nada"
              :model-value="campo.rotuloMin ?? ''"
              :maxlength="40"
              @update:model-value="atualizar(i, { rotuloMin: $event })"
            />
            <AppInput
              label="Texto da maior nota (opcional)"
              placeholder="Ex.: Muito"
              :model-value="campo.rotuloMax ?? ''"
              :maxlength="40"
              @update:model-value="atualizar(i, { rotuloMax: $event })"
            />
          </template>

          <p class="text-xs text-muted-foreground sm:col-span-2">
            <PainelFormulariosIconeTipo :tipo="campo.tipo" class="mr-1 text-violet-600 dark:text-violet-300" />
            {{ TIPOS_CAMPO[campo.tipo].dica }}
          </p>
        </div>
      </li>

      <!-- Onde o campo arrastado vai entrar -->
      <li
        v-if="arrastando && destino !== null"
        key="linha-destino"
        class="pointer-events-none absolute inset-x-1 !mt-0 flex items-center"
        :style="{ top: `${linhaTopo}px` }"
        aria-hidden="true"
      >
        <span class="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-violet-600 bg-card dark:border-violet-400" />
        <span class="h-0.5 flex-1 rounded-full bg-violet-600 dark:bg-violet-400" />
      </li>
    </TransitionGroup>

    <!-- Adicionar -->
    <div>
      <AppButton
        variant="outline"
        size="sm"
        class="w-full border-dashed sm:w-auto"
        :disabled="campos.length >= MAXIMO"
        :aria-expanded="menuTipos"
        @click="menuTipos = !menuTipos"
      >
        <i class="fa-solid text-xs" :class="menuTipos ? 'fa-xmark' : 'fa-plus'" aria-hidden="true" />
        {{ menuTipos ? 'Fechar' : 'Adicionar campo' }}
      </AppButton>
      <span v-if="campos.length >= MAXIMO" class="ml-2 text-xs text-muted-foreground">Limite de {{ MAXIMO }} campos.</span>

      <div v-if="menuTipos" class="mt-3 grid gap-2 sm:grid-cols-2 2xl:grid-cols-3" role="group" aria-label="Escolha o tipo do campo">
        <button
          v-for="tipo in tipos"
          :key="tipo"
          type="button"
          class="flex items-start gap-3 rounded-xl border border-border p-3 text-left transition-colors hover:border-violet-500/40 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          @click="adicionar(tipo)"
        >
          <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-300">
            <PainelFormulariosIconeTipo :tipo="tipo" class="text-[12px]" />
          </span>
          <span class="min-w-0">
            <span class="block text-sm">{{ TIPOS_CAMPO[tipo].rotulo }}</span>
            <span class="block text-xs text-muted-foreground">{{ TIPOS_CAMPO[tipo].dica }}</span>
          </span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* A alça não rola a tela no celular: o dedo arrasta o campo. */
.alca {
  touch-action: none;
}
.lista-campos-move {
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}
@media (prefers-reduced-motion: reduce) {
  .lista-campos-move {
    transition: none;
  }
}
.botao-icone {
  @apply flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:pointer-events-none disabled:opacity-30;
}
</style>
