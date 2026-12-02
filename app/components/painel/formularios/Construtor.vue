<script setup lang="ts">
// Construtor de campos (<PainelFormulariosConstrutor v-model="campos" />):
// adicionar por tipo, reordenar (↑ ↓), editar rótulo, ajuda, obrigatório,
// opções e faixa da escala, trocar o tipo e remover (com confirmação na linha).
const campos = defineModel<CampoFormulario[]>({ required: true })

const MAXIMO = 40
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

const opcoesTipo = LISTA_TIPOS_CAMPO.map(t => ({ valor: t, rotulo: TIPOS_CAMPO[t].rotulo }))
const opcoesMin = Array.from({ length: 10 }, (_, n) => ({ valor: String(n), rotulo: String(n) }))
function opcoesMax(min: number) {
  return Array.from({ length: 10 - min }, (_, i) => ({ valor: String(min + 1 + i), rotulo: String(min + 1 + i) }))
}

const semWhatsapp = computed(() => !campos.value.some(c => c.tipo === 'whatsapp'))
const semNome = computed(() => !campos.value.some(c => c.tipo === 'nome'))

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
  if (campos.value.length >= MAXIMO) return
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

function mover(i: number, passo: -1 | 1) {
  const j = i + passo
  const lista = [...campos.value]
  const a = lista[i]
  const b = lista[j]
  if (!a || !b) return
  lista[i] = b
  lista[j] = a
  campos.value = lista
  // O foco acompanha o botão do campo que mudou de lugar.
  focar(`#${CSS.escape(`${idLista}-${a.id}-${passo < 0 ? 'subir' : 'descer'}`)}`)
}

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
      Nenhuma pergunta ainda. Use "Adicionar campo" abaixo.
    </p>

    <ol v-else class="space-y-2">
      <li
        v-for="(campo, i) in campos"
        :key="campo.id"
        class="rounded-xl border bg-card transition-colors"
        :class="aberto === campo.id ? 'border-violet-500/40 ring-1 ring-violet-500/20' : 'border-border'"
      >
        <!-- Linha do campo -->
        <div class="flex items-center gap-2 px-2.5 py-2 sm:gap-3 sm:px-3">
          <span class="w-5 shrink-0 text-center text-xs tabular-nums text-muted-foreground">{{ i + 1 }}</span>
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
            :label="campo.tipo === 'lista' ? 'Texto antes de escolher (opcional)' : 'Exemplo dentro do campo (opcional)'"
            :placeholder="campo.tipo === 'lista' ? 'Toque para escolher' : 'Ex.: Salto - SP'"
            :model-value="campo.placeholder ?? ''"
            :maxlength="120"
            @update:model-value="atualizar(i, { placeholder: $event })"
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
    </ol>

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
          v-for="tipo in LISTA_TIPOS_CAMPO"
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
.botao-icone {
  @apply flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:pointer-events-none disabled:opacity-30;
}
</style>
